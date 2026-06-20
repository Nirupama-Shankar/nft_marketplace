"""
Read endpoints for browsing NFTs. The indexer is what writes this data --
these routes are pure reads against PostgreSQL, never the chain directly,
which is what makes the browse page fast.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import NFT
from app.schemas.nft import NFTOut, NFTListOut

router = APIRouter(prefix="/nfts", tags=["nfts"])


@router.get("", response_model=NFTListOut)
async def list_nfts(
    db: AsyncSession = Depends(get_db),
    category: str | None = Query(None, description="Filter by category"),
    search: str | None = Query(None, description="Search by name or creator address"),
    owner: str | None = Query(None, description="Filter by current owner address"),
    creator: str | None = Query(None, description="Filter by original creator address"),
    limit: int = Query(24, le=100),
    offset: int = Query(0, ge=0),
):
    stmt = select(NFT).options(selectinload(NFT.royalty_splits))
    count_stmt = select(func.count()).select_from(NFT)

    if category:
        stmt = stmt.where(NFT.category == category)
        count_stmt = count_stmt.where(NFT.category == category)
    if owner:
        stmt = stmt.where(NFT.owner_address == owner)
        count_stmt = count_stmt.where(NFT.owner_address == owner)
    if creator:
        stmt = stmt.where(NFT.creator_address == creator)
        count_stmt = count_stmt.where(NFT.creator_address == creator)
    if search:
        search_filter = or_(
            NFT.name.ilike(f"%{search}%"),
            NFT.creator_address.ilike(f"%{search}%"),
        )
        stmt = stmt.where(search_filter)
        count_stmt = count_stmt.where(search_filter)

    stmt = stmt.order_by(NFT.created_at.desc()).limit(limit).offset(offset)

    result = await db.execute(stmt)
    items = result.scalars().all()

    total_result = await db.execute(count_stmt)
    total = total_result.scalar_one()

    return NFTListOut(items=items, total=total)


@router.get("/{nft_id}", response_model=NFTOut)
async def get_nft(nft_id: int, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(NFT)
        .options(selectinload(NFT.royalty_splits))
        .where(NFT.id == nft_id)
    )
    result = await db.execute(stmt)
    nft = result.scalar_one_or_none()
    if nft is None:
        raise HTTPException(status_code=404, detail="NFT not found")
    return nft


@router.get("/by-token/{contract_address}/{token_id}", response_model=NFTOut)
async def get_nft_by_token(
    contract_address: str, token_id: int, db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(NFT)
        .options(selectinload(NFT.royalty_splits))
        .where(
            NFT.contract_address == contract_address,
            NFT.token_id == token_id,
        )
    )
    result = await db.execute(stmt)
    nft = result.scalar_one_or_none()
    if nft is None:
        raise HTTPException(status_code=404, detail="NFT not found")
    return nft
