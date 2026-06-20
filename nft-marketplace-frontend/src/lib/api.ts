import { API_BASE_URL } from "../config/contracts";

export interface RoyaltySplit {
  recipient_address: string;
  basis_points: number;
}

export interface NFT {
  id: number;
  contract_address: string;
  token_id: number;
  owner_address: string;
  creator_address: string;
  token_uri: string;
  name: string | null;
  description: string | null;
  image_url: string | null;
  category: string | null;
  total_royalty_basis_points: number;
  minted_at_block: number;
  created_at: string;
  royalty_splits: RoyaltySplit[];
}

export interface Listing {
  id: number;
  listing_id: number;
  nft_contract_address: string;
  token_id: number;
  seller_address: string;
  price_wei: string;
  status: string;
  listed_at_block: number;
  created_at: string;
}

export interface Sale {
  id: number;
  listing_id: number;
  nft_contract_address: string;
  token_id: number;
  seller_address: string;
  buyer_address: string;
  price_wei: string;
  royalty_amount_wei: string;
  marketplace_fee_wei: string;
  seller_proceeds_wei: string;
  sold_at_block: number;
  sold_at_tx_hash: string;
  created_at: string;
}

export interface RoyaltyPayout {
  nft_contract_address: string;
  token_id: number;
  sale_tx_hash: string;
  recipient_address: string;
  amount_wei: string;
  paid_at_block: number;
  created_at: string;
}

export interface RoyaltyByToken {
  token_id: number;
  nft_contract_address: string;
  nft_name: string | null;
  total_royalty_wei: string;
}

export interface CreatorDashboard {
  recipient_address: string;
  total_earned_wei: string;
  minted_count: number;
  recent_payouts: RoyaltyPayout[];
  earnings_by_token: RoyaltyByToken[];
}

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new ApiError(response.status, text);
  }
  return response.json() as Promise<T>;
}

export interface NFTListParams {
  category?: string;
  search?: string;
  owner?: string;
  creator?: string;
  limit?: number;
  offset?: number;
}

function toQueryString<T extends object>(params: T): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const api = {
  async listNfts(params: NFTListParams = {}): Promise<{ items: NFT[]; total: number }> {
    return request(`/nfts${toQueryString(params)}`);
  },

  async getNft(id: number): Promise<NFT> {
    return request(`/nfts/${id}`);
  },

  async getNftByToken(contractAddress: string, tokenId: number): Promise<NFT> {
    return request(`/nfts/by-token/${contractAddress}/${tokenId}`);
  },

  async listListings(
    params: { status?: string; seller?: string; limit?: number; offset?: number } = {}
  ): Promise<{ items: Listing[]; total: number }> {
    return request(`/listings${toQueryString(params)}`);
  },

  async listSales(
    params: { buyer?: string; seller?: string; limit?: number; offset?: number } = {}
  ): Promise<{ items: Sale[]; total: number }> {
    return request(`/sales${toQueryString(params)}`);
  },

  async getCreatorDashboard(address: string): Promise<CreatorDashboard> {
    return request(`/royalties/dashboard/${address}`);
  },

  async getRecentPayouts(limit = 50): Promise<RoyaltyPayout[]> {
    return request(`/royalties/payouts${toQueryString({ limit })}`);
  },

  async uploadAsset(file: File): Promise<{ ipfs_uri: string; gateway_url: string }> {
    const formData = new FormData();
    formData.append("file", file);
    return request(`/upload/asset`, { method: "POST", body: formData });
  },

  async uploadMetadata(params: {
    name: string;
    description: string;
    image_ipfs_uri: string;
    category: string;
  }): Promise<{ ipfs_uri: string; gateway_url: string }> {
    const formData = new FormData();
    formData.append("name", params.name);
    formData.append("description", params.description);
    formData.append("image_ipfs_uri", params.image_ipfs_uri);
    formData.append("category", params.category);
    return request(`/upload/metadata`, { method: "POST", body: formData });
  },
};

export { ApiError };
