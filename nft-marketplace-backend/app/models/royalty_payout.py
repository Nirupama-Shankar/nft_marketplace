"""
Per-recipient royalty payouts, mirroring RoyaltyNFT.sol's RoyaltyDistributed
event (which fans a single sale's royalty out across collaborators). This is
what powers the "royalty stream" feed on the creator dashboard.
"""

from datetime import datetime

from sqlalchemy import BigInteger, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class RoyaltyPayout(Base):
    __tablename__ = "royalty_payouts"

    id: Mapped[int] = mapped_column(primary_key=True)

    nft_contract_address: Mapped[str] = mapped_column(String(42), index=True)
    token_id: Mapped[int] = mapped_column(BigInteger, index=True)
    sale_tx_hash: Mapped[str] = mapped_column(String(66), index=True)

    recipient_address: Mapped[str] = mapped_column(String(42), index=True)
    amount_wei: Mapped[str] = mapped_column(String(78))

    paid_at_block: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
