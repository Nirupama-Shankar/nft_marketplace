import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { NftCard } from "../components/NftCard";

const categories = ["All", "Art", "Music", "3D", "Photography"];

export function BrowsePage() {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  const { data: nftData, isLoading: nftsLoading } = useQuery({
    queryKey: ["nfts", category, search],
    queryFn: () =>
      api.listNfts({
        category: category === "All" ? undefined : category,
        search: search || undefined,
        limit: 24,
      }),
  });

  const { data: listingData } = useQuery({
    queryKey: ["listings", "active"],
    queryFn: () => api.listListings({ status: "active", limit: 100 }),
  });

  // map token -> active listing price, so the NFT grid can show "Buy now" pricing
  const priceByToken = new Map<string, string>();
  for (const listing of listingData?.items ?? []) {
    priceByToken.set(`${listing.nft_contract_address}-${listing.token_id}`, listing.price_wei);
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <div className="mb-8 flex items-start justify-between gap-6">
        <div>
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-600">
            On-chain royalties enforced
          </div>
          <h1 className="font-display text-3xl font-medium leading-tight text-zinc-900">
            Own what you create.
            <br />
            Earn every resale.
          </h1>
          <p className="mt-2 max-w-md text-sm text-zinc-500">
            A marketplace where creator royalties are locked into the contract — not promises.
          </p>
        </div>
      </div>

      <div className="mb-6 flex items-center gap-2 border-b border-zinc-200 pb-4">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${
              category === cat
                ? "bg-brand-50 font-medium text-brand-600 ring-1 ring-inset ring-brand-200"
                : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
            }`}
          >
            {cat}
          </button>
        ))}
        <input
          type="text"
          placeholder="Search by name, creator…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ml-auto w-56 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-brand-400 focus:outline-none"
        />
      </div>

      {nftsLoading ? (
        <div className="py-20 text-center text-sm text-zinc-400">Loading NFTs…</div>
      ) : nftData && nftData.items.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {nftData.items.map((nft) => (
            <NftCard
              key={nft.id}
              nft={nft}
              priceWei={priceByToken.get(`${nft.contract_address}-${nft.token_id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-200 py-20 text-center text-sm text-zinc-400">
          No NFTs minted yet — head to the Mint tab to create the first one.
        </div>
      )}
    </div>
  );
}
