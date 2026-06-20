import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log(
    "Account balance:",
    ethers.formatEther(await ethers.provider.getBalance(deployer.address)),
    "ETH"
  );

  // 1. Deploy RoyaltyNFT
  const RoyaltyNFT = await ethers.getContractFactory("RoyaltyNFT");
  const nft = await RoyaltyNFT.deploy();
  await nft.waitForDeployment();
  console.log("RoyaltyNFT deployed to:", await nft.getAddress());

  // 2. Deploy Marketplace
  // marketplace fee: 250 basis points = 2.5%
  // fee recipient: the deployer wallet (change this for production)
  const marketplaceFeeBasisPoints = 250;
  const feeRecipient = deployer.address;

  const Marketplace = await ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy(
    marketplaceFeeBasisPoints,
    feeRecipient
  );
  await marketplace.waitForDeployment();
  console.log("Marketplace deployed to:", await marketplace.getAddress());

  console.log("\n--- Deployment summary ---");
  console.log("RoyaltyNFT:  ", await nft.getAddress());
  console.log("Marketplace: ", await marketplace.getAddress());
  console.log("Fee recipient:", feeRecipient);
  console.log("Marketplace fee:", marketplaceFeeBasisPoints / 100, "%");
  console.log(
    "\nSave these addresses -- you'll need them for the backend .env and frontend config."
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
