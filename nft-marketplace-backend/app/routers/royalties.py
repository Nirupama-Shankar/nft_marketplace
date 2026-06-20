"""
Royalty analytics endpoints -- these power the creator dashboard's royalty
stream feed and earnings-by-work chart.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func, Numeric
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import RoyaltyPayout, NFT
from app.schemas.royalty import (
    RoyaltyPayoutOut,
    CreatorDashboardOut,
    RoyaltyByTokenOut,
)

router = APIRouter(prefix="/royalties", tags=["royalties"])


@router.get("/dashboard/{address}", response_model=CreatorDashboardOut)
async def get_creator_dashboard(address: str, db: AsyncSession = Depends(get_db)):
    """
    Aggregated royalty data for one creator/collaborator address: total
    earned, recent payouts, and a breakdown by NFT (for the bar chart).
    """
    # total earned + payout count
    totals_stmt = select(
        func.coalesce(func.sum(RoyaltyPayout.amount_wei.cast(Numeric)), 0),
        func.count(RoyaltyPayout.id),
    ).where(RoyaltyPayout.recipient_address == address)
    totals_result = await db.execute(totals_stmt)
    total_earned, payout_count = totals_result.one()

    # recent payouts (for the live feed)
    recent_stmt = (
        select(RoyaltyPayout)
        .where(RoyaltyPayout.recipient_address == address)
        .order_by(RoyaltyPayout.created_at.desc())
        .limit(20)
    )
    recent_result = await db.execute(recent_stmt)
    recent_payouts = recent_result.scalars().all()

    # earnings grouped by token, joined with NFT name for display
    by_token_stmt = (
        select(
            RoyaltyPayout.token_id,
            RoyaltyPayout.nft_contract_address,
            NFT.name,
            func.sum(RoyaltyPayout.amount_wei.cast(Numeric)),
        )
        .outerjoin(
            NFT,
            (NFT.token_id == RoyaltyPayout.token_id)
            & (NFT.contract_address == RoyaltyPayout.nft_contract_address),
        )
        .where(RoyaltyPayout.recipient_address == address)
        .group_by(RoyaltyPayout.token_id, RoyaltyPayout.nft_contract_address, NFT.name)
        .order_by(func.sum(RoyaltyPayout.amount_wei.cast(Numeric)).desc())
    )
    by_token_result = await db.execute(by_token_stmt)
    earnings_by_token = [
        RoyaltyByTokenOut(
            token_id=row[0],
            nft_contract_address=row[1],
            nft_name=row[2],
            total_royalty_wei=str(int(row[3])),
        )
        for row in by_token_result.all()
    ]

    # how many NFTs this address has minted (as creator)
    minted_count_stmt = select(func.count()).select_from(NFT).where(
        NFT.creator_address == address
    )
    minted_count_result = await db.execute(minted_count_stmt)
    minted_count = minted_count_result.scalar_one()

    return CreatorDashboardOut(
        recipient_address=address,
        total_earned_wei=str(int(total_earned)),
        minted_count=minted_count,
        recent_payouts=recent_payouts,
        earnings_by_token=earnings_by_token,
    )


@router.get("/payouts", response_model=list[RoyaltyPayoutOut])
async def list_recent_payouts(
    db: AsyncSession = Depends(get_db),
    limit: int = Query(50, le=200),
):
    """Global feed of recent royalty payouts across the whole marketplace."""
    stmt = select(RoyaltyPayout).order_by(RoyaltyPayout.created_at.desc()).limit(limit)
    result = await db.execute(stmt)
    return result.scalars().all()
