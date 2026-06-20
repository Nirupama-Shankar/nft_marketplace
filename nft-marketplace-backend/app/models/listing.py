"""
Marketplace listings, mirroring Marketplace.sol's Listed / ListingCancelled /
Sold events.
"""

from datetime import datetime

from sqlalchemy import BigInteger, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)

    # on-chain listing id (the Marketplace contract's own counter)
    listing_id: Mapped[int] = mapped_column(BigInteger, unique=True, index=True)

    nft_contract_address: Mapped[str] = mapped_column(String(42), index=True)
    token_id: Mapped[int] = mapped_column(BigInteger, index=True)

    seller_address: Mapped[str] = mapped_column(String(42), index=True)
    price_wei: Mapped[str] = mapped_column(String(78))  # stored as string: uint256 can exceed int64

    # active | sold | cancelled
    status: Mapped[str] = mapped_column(String(16), default="active", index=True)

    listed_at_block: Mapped[int] = mapped_column(BigInteger)
    listed_at_tx_hash: Mapped[str] = mapped_column(String(66))
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow, onupdate=datetime.utcnow
    )
