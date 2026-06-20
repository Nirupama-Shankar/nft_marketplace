import { useAccount, useConnect, useDisconnect, useChainId, useSwitchChain } from "wagmi";
import { shortenAddress } from "../lib/format";
import { hardhatLocal } from "../config/wagmi";
import { polygonAmoy } from "wagmi/chains";

export function WalletConnectButton() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();

  const isWrongChain = isConnected && chainId !== hardhatLocal.id && chainId !== polygonAmoy.id;

  if (!isConnected) {
    const injectedConnector = connectors.find((c) => c.id === "injected") ?? connectors[0];
    return (
      <button
        onClick={() => injectedConnector && connect({ connector: injectedConnector })}
        disabled={isPending || !injectedConnector}
        className="flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-1.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 disabled:opacity-50"
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  if (isWrongChain) {
    return (
      <button
        onClick={() => switchChain({ chainId: hardhatLocal.id })}
        className="flex items-center gap-2 rounded-lg border border-accent-200 bg-accent-50 px-4 py-1.5 text-sm font-medium text-accent-600 transition-colors hover:bg-accent-100"
      >
        Wrong network — switch
      </button>
    );
  }

  return (
    <button
      onClick={() => disconnect()}
      className="flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-1.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50"
      title="Click to disconnect"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-royalty-600" />
      {address && shortenAddress(address)}
    </button>
  );
}
