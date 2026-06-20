import { useState, useRef } from "react";
import { useAccount } from "wagmi";
import { api } from "../lib/api";
import { useMintNft, type RoyaltySplitInput } from "../hooks/useMintNft";
import { RoyaltySplitBuilder } from "../components/RoyaltySplitBuilder";

type Stage = "idle" | "uploading-asset" | "uploading-metadata" | "minting" | "confirming" | "done";

export function MintPage() {
  const { address, isConnected } = useAccount();
  const { mint, isPending, isConfirming, isConfirmed, error: mintError } = useMintNft();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Art");
  const [totalRoyaltyPercent, setTotalRoyaltyPercent] = useState(8);
  const [splits, setSplits] = useState<RoyaltySplitInput[]>([]);
  const [stage, setStage] = useState<Stage>("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileSelect(selected: File | undefined) {
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  }

  const splitsValid =
    splits.length > 0 && splits.reduce((sum, s) => sum + s.basisPoints, 0) === 10_000;
  const canSubmit =
    isConnected && file && title.trim() && splitsValid && stage === "idle" && !isPending;
  console.log({
  isConnected,
  file,
  title,
  splits,
  splitsValid,
  stage,
  isPending,
});

  async function handleMint() {
    console.log("MINT CLICKED");
    if (!file || !address) return;
    setUploadError(null);

    try {
      setStage("uploading-asset");
      const assetResult = await api.uploadAsset(file);

      setStage("uploading-metadata");
      const metadataResult = await api.uploadMetadata({
        name: title,
        description,
        image_ipfs_uri: assetResult.ipfs_uri,
        category,
      });

      setStage("minting");
      mint({
        to: address,
        metadataUri: metadataResult.ipfs_uri,
        totalRoyaltyBasisPoints: Math.round(totalRoyaltyPercent * 100),
        splits,
      });
      setStage("confirming");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed. Please try again.");
      setStage("idle");
    }
  }

  if (isConfirmed && stage !== "done") {
    setStage("done");
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <h1 className="mb-6 font-display text-xl font-medium text-zinc-900">Mint a new NFT</h1>

      {!isConnected && (
        <div className="mb-6 rounded-lg border border-accent-200 bg-accent-50 px-4 py-3 text-sm text-accent-600">
          Connect your wallet to mint.
        </div>
      )}

      {stage === "done" ? (
        <div className="rounded-xl border border-royalty-100 bg-royalty-50 p-8 text-center">
          <div className="mb-2 text-2xl">✓</div>
          <div className="mb-1 font-display text-lg font-medium text-zinc-900">
            Minted successfully
          </div>
          <p className="text-sm text-zinc-500">Your NFT is on-chain with royalties locked in.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* File drop zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className={`flex h-64 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-colors ${
              file
                ? "border-brand-200 bg-brand-50"
                : "border-zinc-200 bg-zinc-50 hover:border-brand-200 hover:bg-brand-50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4,audio/mp3,model/gltf-binary"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            {previewUrl ? (
              <img src={previewUrl} alt="Preview" className="h-40 rounded-lg object-cover" />
            ) : (
              <>
                <span className="text-sm text-zinc-500">Drop your file here</span>
                <span className="text-xs text-zinc-400">PNG, MP4, MP3, GLB · max 50MB</span>
              </>
            )}
            {file && <span className="text-xs text-brand-600">{file.name}</span>}
          </div>

          {/* Form fields */}
          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Void Bloom #15"
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your work…"
                rows={2}
                className="w-full resize-none rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none"
              >
                {["Art", "Music", "3D", "Photography"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-500">
                Royalty splits (EIP-2981)
              </label>
              <RoyaltySplitBuilder
                creatorAddress={address ?? ""}
                totalRoyaltyPercent={totalRoyaltyPercent}
                onTotalRoyaltyPercentChange={setTotalRoyaltyPercent}
                onSplitsChange={setSplits}
              />
            </div>

            {uploadError && <p className="text-xs text-accent-600">{uploadError}</p>}
            {mintError && (
              <p className="text-xs text-accent-600">{mintError.message.slice(0, 200)}</p>
            )}

            <button
              onClick={handleMint}
              disabled={!canSubmit}
              className="mt-1 rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
            >
              {stage === "uploading-asset" && "Uploading file…"}
              {stage === "uploading-metadata" && "Uploading metadata…"}
              {(stage === "minting" || isPending) && "Confirm in wallet…"}
              {stage === "confirming" && isConfirming && "Minting on-chain…"}
              {stage === "idle" && "Mint NFT ↗"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
