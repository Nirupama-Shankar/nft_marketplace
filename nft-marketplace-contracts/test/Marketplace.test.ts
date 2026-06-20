import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("Marketplace", function () {
  const MARKETPLACE_FEE_BPS = 250; // 2.5%

  async function deployFixture() {
    const [owner, creator, collaborator, buyer, feeRecipient] =
      await ethers.getSigners();

    const RoyaltyNFT = await ethers.getContractFactory("RoyaltyNFT");
    const nft = await RoyaltyNFT.deploy();
    await nft.waitForDeployment();

    const Marketplace = await ethers.getContractFactory("Marketplace");
    const marketplace = await Marketplace.deploy(
      MARKETPLACE_FEE_BPS,
      feeRecipient.address
    );
    await marketplace.waitForDeployment();

    // Mint a token with a 70/30 royalty split between creator and collaborator,
    // total royalty 10%.
    const splits = [
      { recipient: creator.address, basisPoints: 7_000 },
      { recipient: collaborator.address, basisPoints: 3_000 },
    ];
    await nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits);

    return { nft, marketplace, owner, creator, collaborator, buyer, feeRecipient };
  }

  describe("Listing", function () {
    it("lists a token after approval", async function () {
      const { nft, marketplace, creator } = await loadFixture(deployFixture);
      await nft.connect(creator).approve(await marketplace.getAddress(), 0);

      const price = ethers.parseEther("1");
      await expect(marketplace.connect(creator).listItem(await nft.getAddress(), 0, price))
        .to.emit(marketplace, "Listed")
        .withArgs(0, creator.address, await nft.getAddress(), 0, price);

      expect(await marketplace.isListed(await nft.getAddress(), 0)).to.equal(true);
    });

    it("reverts if the marketplace is not approved", async function () {
      const { nft, marketplace, creator } = await loadFixture(deployFixture);
      const price = ethers.parseEther("1");

      await expect(
        marketplace.connect(creator).listItem(await nft.getAddress(), 0, price)
      ).to.be.revertedWithCustomError(marketplace, "MarketplaceNotApproved");
    });

    it("reverts if the caller doesn't own the token", async function () {
      const { nft, marketplace, creator, buyer } = await loadFixture(deployFixture);
      await nft.connect(creator).approve(await marketplace.getAddress(), 0);

      await expect(
        marketplace.connect(buyer).listItem(await nft.getAddress(), 0, ethers.parseEther("1"))
      ).to.be.revertedWithCustomError(marketplace, "NotTokenOwner");
    });

    it("reverts on a zero price listing", async function () {
      const { nft, marketplace, creator } = await loadFixture(deployFixture);
      await nft.connect(creator).approve(await marketplace.getAddress(), 0);

      await expect(
        marketplace.connect(creator).listItem(await nft.getAddress(), 0, 0)
      ).to.be.revertedWithCustomError(marketplace, "PriceMustBeAboveZero");
    });

    it("allows the seller to cancel a listing", async function () {
      const { nft, marketplace, creator } = await loadFixture(deployFixture);
      await nft.connect(creator).approve(await marketplace.getAddress(), 0);
      await marketplace.connect(creator).listItem(await nft.getAddress(), 0, ethers.parseEther("1"));

      await expect(marketplace.connect(creator).cancelListing(0)).to.emit(
        marketplace,
        "ListingCancelled"
      );
      expect(await marketplace.isListed(await nft.getAddress(), 0)).to.equal(false);
    });
  });

  describe("Buying", function () {
    async function listedFixture() {
      const base = await deployFixture();
      const { nft, marketplace, creator } = base;
      const price = ethers.parseEther("1");
      await nft.connect(creator).approve(await marketplace.getAddress(), 0);
      await marketplace.connect(creator).listItem(await nft.getAddress(), 0, price);
      return { ...base, price };
    }

    it("transfers the NFT to the buyer on purchase", async function () {
      const { nft, marketplace, buyer, price } = await loadFixture(listedFixture);

      await marketplace.connect(buyer).buyItem(0, { value: price });
      expect(await nft.ownerOf(0)).to.equal(buyer.address);
    });

    it("splits payment correctly: royalty + marketplace fee + seller proceeds", async function () {
      const { nft, marketplace, creator, collaborator, buyer, feeRecipient, price } =
        await loadFixture(listedFixture);

      const sellerBalanceBefore = await ethers.provider.getBalance(creator.address);
      const feeBalanceBefore = await ethers.provider.getBalance(feeRecipient.address);

      await marketplace.connect(buyer).buyItem(0, { value: price });

      // royalty: 10% of 1 ETH = 0.1 ETH, split 70/30 -> 0.07 / 0.03
      expect(await nft.pendingWithdrawals(creator.address)).to.equal(
        ethers.parseEther("0.07")
      );
      expect(await nft.pendingWithdrawals(collaborator.address)).to.equal(
        ethers.parseEther("0.03")
      );

      // marketplace fee: 2.5% of 1 ETH = 0.025 ETH
      const feeBalanceAfter = await ethers.provider.getBalance(feeRecipient.address);
      expect(feeBalanceAfter - feeBalanceBefore).to.equal(ethers.parseEther("0.025"));

      // seller proceeds: 1 - 0.1 (royalty) - 0.025 (fee) = 0.875 ETH
      const sellerBalanceAfter = await ethers.provider.getBalance(creator.address);
      expect(sellerBalanceAfter - sellerBalanceBefore).to.equal(
        ethers.parseEther("0.875")
      );
    });

    it("reverts if payment doesn't match the listing price", async function () {
      const { marketplace, buyer } = await loadFixture(listedFixture);

      await expect(
        marketplace.connect(buyer).buyItem(0, { value: ethers.parseEther("0.5") })
      ).to.be.revertedWithCustomError(marketplace, "IncorrectPaymentAmount");
    });

    it("reverts buying an already-sold listing", async function () {
      const { marketplace, buyer, owner, price } = await loadFixture(listedFixture);

      await marketplace.connect(buyer).buyItem(0, { value: price });
      await expect(
        marketplace.connect(owner).buyItem(0, { value: price })
      ).to.be.revertedWithCustomError(marketplace, "ListingNotActive");
    });

    it("reverts buying a cancelled listing", async function () {
      const { marketplace, creator, buyer, price } = await loadFixture(listedFixture);

      await marketplace.connect(creator).cancelListing(0);
      await expect(
        marketplace.connect(buyer).buyItem(0, { value: price })
      ).to.be.revertedWithCustomError(marketplace, "ListingNotActive");
    });
  });

  describe("Admin functions", function () {
    it("allows the owner to update the marketplace fee", async function () {
      const { marketplace, owner } = await loadFixture(deployFixture);
      await marketplace.connect(owner).setMarketplaceFee(500);
      expect(await marketplace.marketplaceFeeBasisPoints()).to.equal(500);
    });

    it("reverts if a non-owner tries to update the fee", async function () {
      const { marketplace, creator } = await loadFixture(deployFixture);
      await expect(
        marketplace.connect(creator).setMarketplaceFee(500)
      ).to.be.revertedWithCustomError(marketplace, "OwnableUnauthorizedAccount");
    });

    it("reverts if the new fee exceeds the 10% hard cap", async function () {
      const { marketplace, owner } = await loadFixture(deployFixture);
      await expect(
        marketplace.connect(owner).setMarketplaceFee(1001)
      ).to.be.revertedWithCustomError(marketplace, "FeeTooHigh");
    });
  });
});
