import { useAccount } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
} from "chart.js";
import { api } from "../lib/api";
import { formatWeiToEth, shortenAddress } from "../lib/format";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export function CreatorDashboardPage() {
  const { address, isConnected } = useAccount();

  const { data, isLoading } = useQuery({
    queryKey: ["creator-dashboard", address],
    queryFn: () => api.getCreatorDashboard(address!),
    enabled: !!address,
  });

  if (!isConnected) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-16 text-center">
        <p className="text-sm text-zinc-500">Connect your wallet to view your creator dashboard.</p>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-16 text-center text-sm text-zinc-400">
        Loading dashboard…
      </div>
    );
  }

  const chartData = {
    labels: data.earnings_by_token.map((t) => t.nft_name ?? `Token #${t.token_id}`),
    datasets: [
      {
        data: data.earnings_by_token.map((t) => Number(formatWeiToEth(t.total_royalty_wei, 6).replace(" ETH", ""))),
        backgroundColor: "#534ab7",
        borderRadius: 6,
        barThickness: 18,
      },
    ],
  };

  const chartOptions = {
    indexAxis: "y" as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: true, color: "#f0f0f0" }, ticks: { font: { size: 11 } } },
      y: { grid: { display: false }, ticks: { font: { size: 11 } } },
    },
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-8">
      <div className="mb-6 flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 font-display text-base font-medium text-brand-600">
          {address?.slice(2, 4).toUpperCase()}
        </div>
        <div className="flex-1">
          <div className="font-display text-sm font-medium text-zinc-900">
            {shortenAddress(address ?? "", 6)}
          </div>
          <div className="mt-1 flex gap-5">
            <Stat label="minted" value={String(data.minted_count)} />
            <Stat label="royalties earned" value={formatWeiToEth(data.total_earned_wei)} />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-sm font-medium text-zinc-900">Royalty stream</div>
        </div>

        {data.recent_payouts.length === 0 ? (
          <div className="py-10 text-center text-sm text-zinc-400">
            No royalty payouts yet — they'll appear here after your NFTs are resold.
          </div>
        ) : (
          <div className="mb-6 flex flex-col gap-2.5">
            {data.recent_payouts.map((payout, i) => (
              <div key={i} className="flex items-center gap-3">
                <span
                  className="h-2 w-2 flex-shrink-0 rounded-full"
                  style={{ background: ["#534ab7", "#0f6e56", "#993c1d"][i % 3] }}
                />
                <div className="flex-1 truncate text-xs text-zinc-900">
                  Token #{payout.token_id}{" "}
                  <span className="text-zinc-400">· {shortenAddress(payout.sale_tx_hash)}</span>
                </div>
                <div className="whitespace-nowrap text-xs font-medium text-brand-600">
                  +{formatWeiToEth(payout.amount_wei, 5)}
                </div>
              </div>
            ))}
          </div>
        )}

        {data.earnings_by_token.length > 0 && (
          <>
            <div className="mb-2 text-xs font-medium text-zinc-500">Royalties by work</div>
            <div style={{ height: Math.max(120, data.earnings_by_token.length * 36) }}>
              <Bar data={chartData} options={chartOptions} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-sm font-medium text-zinc-900">{value}</div>
      <div className="text-[11px] text-zinc-400">{label}</div>
    </div>
  );
}
