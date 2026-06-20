import { Link } from "react-router-dom";
import type { NFT } from "../lib/api";
import { resolveIpfsUrl, basisPointsToPercent, shortenAddress } from "../lib/format";

const artBackgrounds = [
  "bg-brand-50",
  "bg-royalty-50",
  "bg-accent-50",
  "bg-amber-50",
  "bg-pink-50",
  "bg-sky-50",
];

function backgroundFor(tokenId: number): string {
  return artBackgrounds[tokenId % artBackgrounds.length];
}

export function NftCard({ nft, priceWei }: { nft: NFT; priceWei?: string }) {
  const imageUrl = resolveIpfsUrl(nft.image_url);

  return (
    <Link
      to={`/nft/${nft.id}`}
      className="group overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors hover:border-zinc-300"
    >
      <div
        className={`relative flex h-32 items-center justify-center ${backgroundFor(nft.token_id)}`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={nft.name ?? `Token #${nft.token_id}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="font-display text-2xl text-zinc-300">#{nft.token_id}</span>
        )}
        {nft.total_royalty_basis_points > 0 && (
          <span className="absolute bottom-2 right-2 rounded-full border border-zinc-200 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-royalty-600">
            {basisPointsToPercent(nft.total_royalty_basis_points)} royalty
          </span>
        )}
      </div>
      <div className="p-3">
        <div className="truncate text-sm font-medium text-zinc-900">
          {nft.name ?? `Untitled #${nft.token_id}`}
        </div>
        <div className="mb-2 truncate text-xs text-zinc-500">
          by {shortenAddress(nft.creator_address)}
        </div>
        <div className="flex items-center justify-between">
          <div>
            {priceWei ? (
              <div className="text-sm font-medium text-brand-600">
                {(Number(priceWei) / 1e18).toFixed(2)} ETH
              </div>
            ) : (
              <div className="text-xs text-zinc-400">Not listed</div>
            )}
          </div>
          {priceWei && (
            <span className="rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600">
              View
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
