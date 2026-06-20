from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ListingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    listing_id: int
    nft_contract_address: str
    token_id: int
    seller_address: str
    price_wei: str
    status: str
    listed_at_block: int
    created_at: datetime


class ListingListOut(BaseModel):
    items: list[ListingOut]
    total: int


class SaleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    listing_id: int
    nft_contract_address: str
    token_id: int
    seller_address: str
    buyer_address: str
    price_wei: str
    royalty_amount_wei: str
    marketplace_fee_wei: str
    seller_proceeds_wei: str
    sold_at_block: int
    sold_at_tx_hash: str
    created_at: datetime


class SaleListOut(BaseModel):
    items: list[SaleOut]
    total: int
