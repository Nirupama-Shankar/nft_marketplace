import { formatEther } from "viem";

/** Formats a wei string/bigint as a human-readable ETH amount, e.g. "1.4 ETH". */
export function formatWeiToEth(weiAmount: string | bigint, decimals = 4): string {
  const wei = typeof weiAmount === "string" ? BigInt(weiAmount) : weiAmount;
  const eth = formatEther(wei);
  const num = Number(eth);
  return `${num.toFixed(decimals).replace(/\.?0+$/, "")} ETH`;
}

/** Shortens an Ethereum address: 0x4f3b...3a9c */
export function shortenAddress(address: string, chars = 4): string {
  if (!address || address.length < chars * 2 + 2) return address;
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}

/** Converts an ipfs:// URI to an HTTP gateway URL for use in <img src>. */
export function resolveIpfsUrl(uri: string | null | undefined): string {
  if (!uri) return "";
  if (uri.startsWith("ipfs://")) {
    const cid = uri.slice("ipfs://".length);
    return `https://gateway.pinata.cloud/ipfs/${cid}`;
  }
  return uri;
}

/** Converts basis points (out of 10,000) to a percentage display string. */
export function basisPointsToPercent(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;
}
