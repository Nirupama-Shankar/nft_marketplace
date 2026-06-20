import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from "wagmi";
import { royaltyNftAbi, marketplaceAbi, ROYALTY_NFT_ADDRESS, MARKETPLACE_ADDRESS } from "../config/contracts";
import { parseEther } from "viem";

/** Checks whether the marketplace is already approved to transfer a given token. */
export function useIsMarketplaceApproved(tokenId: bigint | undefined) {
  const { data: approvedAddress } = useReadContract({
    address: ROYALTY_NFT_ADDRESS,
    abi: royaltyNftAbi,
    functionName: "getApproved",
    args: tokenId !== undefined ? [tokenId] : undefined,
    query: { enabled: tokenId !== undefined },
  });

  return (approvedAddress as string | undefined)?.toLowerCase() === MARKETPLACE_ADDRESS.toLowerCase();
}

/** Approves the marketplace contract to transfer a specific token on the seller's behalf. */
export function useApproveMarketplace() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({ hash });

  function approve(tokenId: bigint) {
    writeContract({
      address: ROYALTY_NFT_ADDRESS,
      abi: royaltyNftAbi,
      functionName: "approve",
      args: [MARKETPLACE_ADDRESS, tokenId],
    }as any);
  }

  return { approve, hash, isPending, isConfirming, isConfirmed, error };
}

/** Lists an already-approved NFT for sale at a fixed price (in ETH). */
export function useListItem() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({ hash });

  function listItem(params: { tokenId: bigint; priceEth: string }) {
    writeContract({
      address: MARKETPLACE_ADDRESS,
      abi: marketplaceAbi,
      functionName: "listItem",
      args: [ROYALTY_NFT_ADDRESS, params.tokenId, parseEther(params.priceEth)],
    }as any);
  }

  return { listItem, hash, isPending, isConfirming, isConfirmed, error };
}

/** Buys a listed NFT. priceWei must exactly match the listing's stored price. */
export function useBuyItem() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({ hash });

  function buyItem(params: { listingId: bigint; priceWei: bigint }) {
    writeContract({
      address: MARKETPLACE_ADDRESS,
      abi: marketplaceAbi,
      functionName: "buyItem",
      args: [params.listingId],
      value: params.priceWei,
    }as any);
  }

  return { buyItem, hash, isPending, isConfirming, isConfirmed, error };
}
