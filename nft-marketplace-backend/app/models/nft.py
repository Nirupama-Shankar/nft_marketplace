"""
NFT and its royalty splits, mirroring RoyaltyNFT.sol's mint() data plus the
metadata fetched from the token's URI (IPFS).
"""

from datetime import datetime

from sqlalchemy import BigInteger, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class NFT(Base):
    __tablename__ = "nfts"

    id: Mapped[int] = mapped_column(primary_key=True)

    # on-chain identity
    contract_address: Mapped[str] = mapped_column(String(42), index=True)
    token_id: Mapped[int] = mapped_column(BigInteger, index=True)

    # ownership + minting info (kept in sync by the indexer on transfers)
    owner_address: Mapped[str] = mapped_column(String(42), index=True)
    creator_address: Mapped[str] = mapped_column(String(42), index=True)

    # metadata
    token_uri: Mapped[str] = mapped_column(String(512))
    name: Mapped[str | None] = mapped_column(String(256), nullable=True)
    description: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    category: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # royalty summary (denormalized from RoyaltySplit rows for fast queries)
    total_royalty_basis_points: Mapped[int] = mapped_column(default=0)

    minted_at_block: Mapped[int] = mapped_column(BigInteger)
    minted_at_tx_hash: Mapped[str] = mapped_column(String(66))
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)

    royalty_splits: Mapped[list["RoyaltySplit"]] = relationship(
        back_populates="nft", cascade="all, delete-orphan"
    )

    __table_args__ = ()


class RoyaltySplit(Base):
    __tablename__ = "royalty_splits"

    id: Mapped[int] = mapped_column(primary_key=True)
    nft_id: Mapped[int] = mapped_column(ForeignKey("nfts.id"), index=True)

    recipient_address: Mapped[str] = mapped_column(String(42), index=True)
    basis_points: Mapped[int] = mapped_column()  # out of 10_000, relative to total royalty

    nft: Mapped["NFT"] = relationship(back_populates="royalty_splits")
