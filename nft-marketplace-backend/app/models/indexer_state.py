"""
Tracks the last block the indexer successfully processed, so it can resume
from where it left off after a restart instead of re-scanning the whole
chain (or worse, missing events).
"""

from sqlalchemy import BigInteger
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class IndexerState(Base):
    __tablename__ = "indexer_state"

    # single-row table; id is always 1
    id: Mapped[int] = mapped_column(primary_key=True)
    last_processed_block: Mapped[int] = mapped_column(BigInteger, default=0)
