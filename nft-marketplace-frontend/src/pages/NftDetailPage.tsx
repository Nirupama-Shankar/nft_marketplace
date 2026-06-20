import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import { api } from "../lib/api";
import { resolveIpfsUrl, basisPointsToPercent, shortenAddress, formatWeiToEth } from "../lib/format";
import { useBuyItem } from "../hooks/useMarketplace";
import { useState } from "react";
import { useApproveMarketplace, useListItem } from "../hooks/useMarketplace";

export function NftDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isConnected } = useAccount();
  const { buyItem, isPending, isConfirming, isConfirmed, error } = useBuyItem();
  const [priceEth, setPriceEth] = useState("");

  const {
    approve,
    isPending: approvePending,
    isConfirming: approveConfirming,
    isConfirmed: approveConfirmed,
  } = useApproveMarketplace();

  const {
    listItem,
    isPending: listPending,
    isConfirming: listConfirming,
    isConfirmed: listConfirmed,
  } = useListItem();

  const { data: nft, isLoading } = useQuery({
    queryKey: ["nft", id],
    queryFn: () => api.getNft(Number(id)),
    enabled: !!id,
  });

  const { data: listingData } = useQuery({
    queryKey: ["listings", "for-nft", nft?.contract_address, nft?.token_id],
    queryFn: () => api.listListings({ status: "active", limit: 100 }),
    enabled: !!nft,
  });

  const listing = listingData?.items.find(
    (l) => l.nft_contract_address === nft?.contract_address && l.token_id === nft?.token_id
  );

  if (isLoading || !nft) {
    return <div className="px-5 py-16 text-center text-sm text-zinc-400">Loading…</div>;
  }

  const imageUrl = resolveIpfsUrl(nft.image_url);

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-brand-50">
          {imageUrl ? (
            <img src={imageUrl} alt={nft.name ?? ""} className="h-full w-full object-cover" />
          ) : (
            <span className="font-display text-4xl text-zinc-300">#{nft.token_id}</span>
          )}
        </div>

        <div>
          <h1 className="font-display text-2xl font-medium text-zinc-900">
            {nft.name ?? `Untitled #${nft.token_id}`}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">by {shortenAddress(nft.creator_address)}</p>

          {nft.description && <p className="mt-4 text-sm text-zinc-600">{nft.description}</p>}

          <div className="mt-6 rounded-lg bg-zinc-50 p-3">
            <div className="mb-2 text-xs font-medium text-zinc-500">
              Royalty splits ({basisPointsToPercent(nft.total_royalty_basis_points)} total)
            </div>
            <div className="flex flex-col gap-1.5">
              {nft.royalty_splits.map((split, i) => (
                <div key={i} className="flex justify-between text-xs text-zinc-700">
                  <span>{shortenAddress(split.recipient_address)}</span>
                  <span className="font-medium text-brand-600">
                    {basisPointsToPercent(split.basis_points)} of royalty
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6">
            {listing ? (
              isConfirmed ? (
                <div className="rounded-lg border border-royalty-100 bg-royalty-50 px-4 py-3 text-sm text-royalty-600">
                  Purchase confirmed — the NFT is now in your wallet.
                </div>
              ) : (
                <>
                  <div className="mb-2 text-2xl font-medium text-brand-600">
                    {formatWeiToEth(listing.price_wei)}
                  </div>
                  <button
                    onClick={() =>
                      buyItem({
                        listingId: BigInt(listing.listing_id),
                        priceWei: BigInt(listing.price_wei),
                      })
                    }
                    disabled={!isConnected || isPending || isConfirming}
                    className="w-full rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                  >
                    {!isConnected
                      ? "Connect wallet to buy"
                      : isPending
                        ? "Confirm in wallet…"
                        : isConfirming
                          ? "Processing purchase…"
                          : "Buy now"}
                  </button>
                  {error && (
                    <p className="mt-2 text-xs text-accent-600">{error.message.slice(0, 200)}</p>
                  )}
                </>
              )
            ) : (
          <div className="rounded-lg border border-zinc-200 p-4">
            <div className="mb-3">
              <label className="mb-1 block text-xs font-medium text-zinc-500">
                Sale Price (ETH)
              </label>

              <input
                type="number"
                step="0.01"
                placeholder="1"
                value={priceEth}
                onChange={(e) => setPriceEth(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm"
              />
            </div>

            {!approveConfirmed ? (
              <button
                onClick={() => approve(BigInt(nft.token_id))}
                disabled={approvePending || approveConfirming}
                className="w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-medium text-white"
              >
                {approvePending
                  ? "Confirm approval..."
                  : approveConfirming
                  ? "Approving..."
                  : "Approve Marketplace"}
              </button>
            ) : (
              <button
                onClick={() =>
                  listItem({
                    tokenId: BigInt(nft.token_id),
                    priceEth,
                  })
                }
                disabled={!priceEth || listPending || listConfirming}
                className="w-full rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white"
              >
                {listPending
                  ? "Confirm listing..."
                  : listConfirming
                  ? "Listing..."
                  : "List NFT"}
              </button>
            )}

            {listConfirmed && (
              <p className="mt-3 text-sm text-green-600">
                NFT listed successfully.
              </p>
            )}
          </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
