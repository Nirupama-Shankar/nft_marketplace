import { useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { royaltyNftAbi, ROYALTY_NFT_ADDRESS } from "../config/contracts";

export interface RoyaltySplitInput {
  recipient: `0x${string}`;
  basisPoints: number;
}

/**
 * Encapsulates the on-chain mint transaction: RoyaltyNFT.mint(to, uri,
 * totalRoyaltyBasisPoints, splits). The caller is responsible for
 * uploading the asset + metadata to IPFS first (see api.uploadAsset /
 * api.uploadMetadata) and passing the resulting metadata URI here.
 */
export function useMintNft() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();

  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash,
  });

  function mint(params: {
    to: `0x${string}`;
    metadataUri: string;
    totalRoyaltyBasisPoints: number;
    splits: RoyaltySplitInput[];
  }) {
    writeContract({
      address: ROYALTY_NFT_ADDRESS,
      abi: royaltyNftAbi,
      functionName: "mint",
      args: [
        params.to,
        params.metadataUri,
        params.totalRoyaltyBasisPoints,
        params.splits.map((s) => ({
          recipient: s.recipient,
          basisPoints: s.basisPoints,
        })),
      ],
    });
  }

  return {
    mint,
    hash,
    isPending,
    isConfirming,
    isConfirmed,
    error,
  };
}
