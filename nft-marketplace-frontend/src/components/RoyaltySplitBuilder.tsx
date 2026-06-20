import { useState } from "react";
import type { RoyaltySplitInput } from "../hooks/useMintNft";
import { useEffect } from "react";

interface SplitRow {
  id: string;
  label: string;
  address: string;
  percentOfRoyalty: number; // 0-100, relative to totalRoyaltyPercent, must sum to 100 across rows
}

interface Props {
  creatorAddress: string;
  totalRoyaltyPercent: number;
  onTotalRoyaltyPercentChange: (value: number) => void;
  onSplitsChange: (splits: RoyaltySplitInput[]) => void;
}

export function RoyaltySplitBuilder({
  creatorAddress,
  totalRoyaltyPercent,
  onTotalRoyaltyPercentChange,
  onSplitsChange,
}: Props) {
  const [rows, setRows] = useState<SplitRow[]>([
    { id: "creator", label: "You (creator)", address: creatorAddress, percentOfRoyalty: 100 },
  ]);
  useEffect(() => {
  if (!creatorAddress) return;

  onSplitsChange([
    {
      recipient: creatorAddress as `0x${string}`,
      basisPoints: 10000,
    },
  ]);
}, [creatorAddress]);

  function updateRows(next: SplitRow[]) {
    setRows(next);
    const splits: RoyaltySplitInput[] = next
      .filter((r) => r.address)
      .map((r) => ({
        recipient: r.address as `0x${string}`,
        basisPoints: Math.round((r.percentOfRoyalty / 100) * 10_000),
      }));
    onSplitsChange(splits);
  }

  function addCollaborator() {
    if (rows.length >= 4) return;
    const evenShare = Math.floor(100 / (rows.length + 1));
    const next = rows.map((r) => ({ ...r, percentOfRoyalty: evenShare }));
    next.push({
      id: `collab-${Date.now()}`,
      label: "",
      address: "",
      percentOfRoyalty: 100 - evenShare * rows.length,
    });
    updateRows(next);
  }

  function removeRow(id: string) {
    updateRows(rows.filter((r) => r.id !== id));
  }

  function updateRow(id: string, patch: Partial<SplitRow>) {
    updateRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  const total = rows.reduce((sum, r) => sum + r.percentOfRoyalty, 0);
  const totalIsValid = total === 100;

  return (
    <div className="rounded-lg bg-zinc-50 p-3">
      <div className="mb-3 flex items-center justify-between">
        <label className="text-xs font-medium text-zinc-500">Total royalty</label>
        <span className="text-xs font-medium text-brand-600">{totalRoyaltyPercent}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={25}
        step={0.5}
        value={totalRoyaltyPercent}
        onChange={(e) => onTotalRoyaltyPercentChange(Number(e.target.value))}
        className="mb-4 w-full accent-brand-600"
      />

      <div className="mb-2 text-xs font-medium text-zinc-500">Split between collaborators</div>
      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center gap-2">
            <input
              type="text"
              value={row.id === "creator" ? row.label : row.address}
              onChange={(e) =>
                updateRow(row.id, row.id === "creator" ? {} : { address: e.target.value })
              }
              readOnly={row.id === "creator"}
              placeholder="Collaborator wallet address (0x…)"
              className="flex-1 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-brand-400 focus:outline-none disabled:bg-zinc-100"
            />
            <input
              type="range"
              min={0}
              max={100}
              value={row.percentOfRoyalty}
              onChange={(e) => updateRow(row.id, { percentOfRoyalty: Number(e.target.value) })}
              className="w-24 accent-brand-600"
            />
            <span className="w-10 text-right text-xs font-medium text-brand-600">
              {row.percentOfRoyalty}%
            </span>
            {row.id !== "creator" && (
              <button
                onClick={() => removeRow(row.id)}
                className="text-xs text-zinc-400 hover:text-accent-600"
                aria-label="Remove collaborator"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={addCollaborator}
        disabled={rows.length >= 4}
        className="mt-3 text-xs font-medium text-brand-600 hover:text-brand-800 disabled:text-zinc-300"
      >
        + Add collaborator
      </button>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-200">
        <div
          className={`h-full rounded-full transition-all ${totalIsValid ? "bg-brand-600" : "bg-accent-200"}`}
          style={{ width: `${Math.min(total, 100)}%` }}
        />
      </div>
      <div
        className={`mt-1 text-right text-xs ${totalIsValid ? "text-zinc-500" : "text-accent-600"}`}
      >
        {total}% of royalty allocated · EIP-2981 on-chain
        {!totalIsValid && " — must total 100%"}
      </div>
    </div>
  );
}
