"""
Completed sales, mirroring Marketplace.sol's Sold event. This is the core
table the analytics dashboard reads from.
"""

from datetime import datetime

from sqlalchemy import BigInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Sale(Base):
    __tablename__ = "sales"

    id: Mapped[int] = mapped_column(primary_key=True)

    listing_id: Mapped[int] = mapped_column(BigInteger, index=True)
    nft_contract_address: Mapped[str] = mapped_column(String(42), index=True)
    token_id: Mapped[int] = mapped_column(BigInteger, index=True)

    seller_address: Mapped[str] = mapped_column(String(42), index=True)
    buyer_address: Mapped[str] = mapped_column(String(42), index=True)

    price_wei: Mapped[str] = mapped_column(String(78))
    royalty_amount_wei: Mapped[str] = mapped_column(String(78))
    marketplace_fee_wei: Mapped[str] = mapped_column(String(78))
    seller_proceeds_wei: Mapped[str] = mapped_column(String(78))

    sold_at_block: Mapped[int] = mapped_column(BigInteger)
    sold_at_tx_hash: Mapped[str] = mapped_column(String(66), unique=True)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
