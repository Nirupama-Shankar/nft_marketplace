from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RoyaltySplitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    recipient_address: str
    basis_points: int


class NFTOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    contract_address: str
    token_id: int
    owner_address: str
    creator_address: str
    token_uri: str
    name: str | None
    description: str | None
    image_url: str | None
    category: str | None
    total_royalty_basis_points: int
    minted_at_block: int
    created_at: datetime
    royalty_splits: list[RoyaltySplitOut]


class NFTListOut(BaseModel):
    items: list[NFTOut]
    total: int
