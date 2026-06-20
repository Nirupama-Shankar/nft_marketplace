import royaltyNftAbiJson from "../abi/RoyaltyNFT.json";
import marketplaceAbiJson from "../abi/Marketplace.json";
import type { Abi } from "viem";

export const royaltyNftAbi = royaltyNftAbiJson as Abi;
export const marketplaceAbi = marketplaceAbiJson as Abi;

function requireAddress(value: string | undefined, name: string): `0x${string}` {
  if (!value || !value.startsWith("0x")) {
    console.warn(
      `${name} is not set in your .env file. Contract calls will fail until ` +
        "you deploy the contracts and set this -- see the frontend README."
    );
    return "0x0000000000000000000000000000000000000000";
  }
  return value as `0x${string}`;
}

export const ROYALTY_NFT_ADDRESS = requireAddress(
  import.meta.env.VITE_ROYALTY_NFT_ADDRESS,
  "VITE_ROYALTY_NFT_ADDRESS"
);

export const MARKETPLACE_ADDRESS = requireAddress(
  import.meta.env.VITE_MARKETPLACE_ADDRESS,
  "VITE_MARKETPLACE_ADDRESS"
);

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";
