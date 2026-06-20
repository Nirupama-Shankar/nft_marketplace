"""
Read endpoints for marketplace listings and sales. Like nfts.py, these are
pure reads against the indexer's PostgreSQL tables.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Listing, Sale
from app.schemas.listing import ListingListOut, SaleListOut

router = APIRouter(tags=["listings"])


@router.get("/listings", response_model=ListingListOut)
async def list_listings(
    db: AsyncSession = Depends(get_db),
    status: str = Query("active", description="active | sold | cancelled"),
    seller: str | None = Query(None),
    limit: int = Query(24, le=100),
    offset: int = Query(0, ge=0),
):
    stmt = select(Listing).where(Listing.status == status)
    count_stmt = select(func.count()).select_from(Listing).where(Listing.status == status)

    if seller:
        stmt = stmt.where(Listing.seller_address == seller)
        count_stmt = count_stmt.where(Listing.seller_address == seller)

    stmt = stmt.order_by(Listing.created_at.desc()).limit(limit).offset(offset)

    result = await db.execute(stmt)
    items = result.scalars().all()

    total_result = await db.execute(count_stmt)
    total = total_result.scalar_one()

    return ListingListOut(items=items, total=total)


@router.get("/sales", response_model=SaleListOut)
async def list_sales(
    db: AsyncSession = Depends(get_db),
    buyer: str | None = Query(None),
    seller: str | None = Query(None),
    limit: int = Query(24, le=100),
    offset: int = Query(0, ge=0),
):
    stmt = select(Sale)
    count_stmt = select(func.count()).select_from(Sale)

    if buyer:
        stmt = stmt.where(Sale.buyer_address == buyer)
        count_stmt = count_stmt.where(Sale.buyer_address == buyer)
    if seller:
        stmt = stmt.where(Sale.seller_address == seller)
        count_stmt = count_stmt.where(Sale.seller_address == seller)

    stmt = stmt.order_by(Sale.created_at.desc()).limit(limit).offset(offset)

    result = await db.execute(stmt)
    items = result.scalars().all()

    total_result = await db.execute(count_stmt)
    total = total_result.scalar_one()

    return SaleListOut(items=items, total=total)
