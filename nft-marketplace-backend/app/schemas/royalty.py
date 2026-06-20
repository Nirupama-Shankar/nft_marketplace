from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RoyaltyPayoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nft_contract_address: str
    token_id: int
    sale_tx_hash: str
    recipient_address: str
    amount_wei: str
    paid_at_block: int
    created_at: datetime


class CreatorRoyaltySummary(BaseModel):
    """Total royalties earned by a creator address, broken down by NFT."""

    recipient_address: str
    total_earned_wei: str
    payout_count: int


class RoyaltyByTokenOut(BaseModel):
    token_id: int
    nft_contract_address: str
    nft_name: str | None
    total_royalty_wei: str


class CreatorDashboardOut(BaseModel):
    recipient_address: str
    total_earned_wei: str
    minted_count: int
    recent_payouts: list[RoyaltyPayoutOut]
    earnings_by_token: list[RoyaltyByTokenOut]
