import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("RoyaltyNFT", function () {
  async function deployFixture() {
    const [owner, creator, collaborator, buyer] = await ethers.getSigners();

    const RoyaltyNFT = await ethers.getContractFactory("RoyaltyNFT");
    const nft = await RoyaltyNFT.deploy();
    await nft.waitForDeployment();

    return { nft, owner, creator, collaborator, buyer };
  }

  describe("Minting", function () {
    it("mints a token with a single royalty recipient", async function () {
      const { nft, creator } = await loadFixture(deployFixture);

      const splits = [{ recipient: creator.address, basisPoints: 10_000 }];
      await expect(
        nft.connect(creator).mint(creator.address, "ipfs://token1", 800, splits)
      )
        .to.emit(nft, "Minted")
        .withArgs(0, creator.address, "ipfs://token1", 800);

      expect(await nft.ownerOf(0)).to.equal(creator.address);
      expect(await nft.tokenURI(0)).to.equal("ipfs://token1");
    });

    it("mints a token with multiple royalty collaborators", async function () {
      const { nft, creator, collaborator } = await loadFixture(deployFixture);

      const splits = [
        { recipient: creator.address, basisPoints: 7_000 },
        { recipient: collaborator.address, basisPoints: 3_000 },
      ];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits);

      const storedSplits = await nft.royaltySplitsOf(0);
      expect(storedSplits.length).to.equal(2);
      expect(storedSplits[0].recipient).to.equal(creator.address);
      expect(storedSplits[0].basisPoints).to.equal(7_000);
      expect(storedSplits[1].recipient).to.equal(collaborator.address);
      expect(storedSplits[1].basisPoints).to.equal(3_000);
    });

    it("reverts if splits don't sum to 10000 basis points", async function () {
      const { nft, creator, collaborator } = await loadFixture(deployFixture);

      const splits = [
        { recipient: creator.address, basisPoints: 7_000 },
        { recipient: collaborator.address, basisPoints: 2_000 }, // sums to 9000, not 10000
      ];

      await expect(
        nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits)
      ).to.be.revertedWithCustomError(nft, "InvalidSplitsTotal");
    });

    it("reverts if royalty exceeds the 25% hard cap", async function () {
      const { nft, creator } = await loadFixture(deployFixture);
      const splits = [{ recipient: creator.address, basisPoints: 10_000 }];

      await expect(
        nft.connect(creator).mint(creator.address, "ipfs://token1", 2600, splits)
      ).to.be.revertedWithCustomError(nft, "RoyaltyTooHigh");
    });

    it("reverts if splits array is empty", async function () {
      const { nft, creator } = await loadFixture(deployFixture);

      await expect(
        nft.connect(creator).mint(creator.address, "ipfs://token1", 500, [])
      ).to.be.revertedWithCustomError(nft, "EmptySplits");
    });
  });

  describe("EIP-2981 royaltyInfo", function () {
    it("reports the NFT contract itself as the royalty receiver", async function () {
      const { nft, creator } = await loadFixture(deployFixture);
      const splits = [{ recipient: creator.address, basisPoints: 10_000 }];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits); // 10%

      const salePrice = ethers.parseEther("1");
      const [receiver, royaltyAmount] = await nft.royaltyInfo(0, salePrice);

      expect(receiver).to.equal(await nft.getAddress());
      expect(royaltyAmount).to.equal(ethers.parseEther("0.1")); // 10% of 1 ETH
    });
  });

  describe("Royalty distribution", function () {
    it("splits a royalty payment across collaborators by basis points", async function () {
      const { nft, creator, collaborator } = await loadFixture(deployFixture);

      const splits = [
        { recipient: creator.address, basisPoints: 7_000 }, // 70%
        { recipient: collaborator.address, basisPoints: 3_000 }, // 30%
      ];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits);

      const royaltyAmount = ethers.parseEther("1");
      await nft.distributeRoyalty(0, { value: royaltyAmount });

      expect(await nft.pendingWithdrawals(creator.address)).to.equal(
        ethers.parseEther("0.7")
      );
      expect(await nft.pendingWithdrawals(collaborator.address)).to.equal(
        ethers.parseEther("0.3")
      );
    });

    it("lets a collaborator withdraw their accumulated royalties", async function () {
      const { nft, creator, collaborator } = await loadFixture(deployFixture);

      const splits = [
        { recipient: creator.address, basisPoints: 5_000 },
        { recipient: collaborator.address, basisPoints: 5_000 },
      ];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 1000, splits);
      await nft.distributeRoyalty(0, { value: ethers.parseEther("1") });

      const balanceBefore = await ethers.provider.getBalance(collaborator.address);
      const tx = await nft.connect(collaborator).withdraw();
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
      const balanceAfter = await ethers.provider.getBalance(collaborator.address);

      expect(balanceAfter - balanceBefore + gasUsed).to.equal(
        ethers.parseEther("0.5")
      );
      expect(await nft.pendingWithdrawals(collaborator.address)).to.equal(0);
    });

    it("reverts withdraw() if there is nothing to withdraw", async function () {
      const { nft, buyer } = await loadFixture(deployFixture);
      await expect(nft.connect(buyer).withdraw()).to.be.revertedWithCustomError(
        nft,
        "NothingToWithdraw"
      );
    });
  });

  describe("Burning", function () {
    it("allows the owner to burn their token", async function () {
      const { nft, creator } = await loadFixture(deployFixture);
      const splits = [{ recipient: creator.address, basisPoints: 10_000 }];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 500, splits);

      await nft.connect(creator).burn(0);
      await expect(nft.ownerOf(0)).to.be.reverted;
    });

    it("reverts if a non-owner tries to burn", async function () {
      const { nft, creator, buyer } = await loadFixture(deployFixture);
      const splits = [{ recipient: creator.address, basisPoints: 10_000 }];
      await nft.connect(creator).mint(creator.address, "ipfs://token1", 500, splits);

      await expect(nft.connect(buyer).burn(0)).to.be.revertedWithCustomError(
        nft,
        "NotTokenOwnerOrApproved"
      );
    });
  });
});
