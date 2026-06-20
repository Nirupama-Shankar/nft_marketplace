"""
Background indexer service.

Polls the chain for events from the RoyaltyNFT and Marketplace contracts and
writes them into PostgreSQL. Runs as an asyncio background task started
alongside the FastAPI app (see app/main.py's lifespan handler) -- this is
deliberately NOT a separate worker process for simplicity, since a final
year project doesn't need that operational complexity. (For a production
system you'd split this into its own process/container so a crash in one
doesn't take down the other.)

Recovery: the last successfully processed block is persisted in the
indexer_state table after each batch, so a restart resumes from there
instead of re-scanning the whole chain or silently skipping blocks.
"""

import asyncio
import json
import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


from app.config import get_settings
from app.database import AsyncSessionLocal
from app.models import NFT, RoyaltySplit, Listing, Sale, RoyaltyPayout, IndexerState
from app.services.web3_client import (
    get_w3,
    get_royalty_nft_contract,
    get_marketplace_contract,
)

logger = logging.getLogger("indexer")


async def _get_or_create_state(db: AsyncSession) -> IndexerState:
    result = await db.execute(select(IndexerState).where(IndexerState.id == 1))
    state = result.scalar_one_or_none()
    if state is None:
        settings = get_settings()
        state = IndexerState(id=1, last_processed_block=settings.indexer_start_block)
        db.add(state)
        await db.commit()
        await db.refresh(state)
    return state

logger.info("DEBUG: Entered _handle_minted_event")
async def _handle_minted_event(db: AsyncSession, event, nft_contract) -> None:
    args = event["args"]
    token_id = args["tokenId"]
    creator = args["creator"]
    token_uri = args["tokenURI"]
    total_royalty_bps = args["totalRoyaltyBasisPoints"]

    # Avoid duplicate inserts if the indexer reprocesses a block range.
    existing = await db.execute(
        select(NFT).where(
            NFT.contract_address == nft_contract.address,
            NFT.token_id == token_id,
        )
    )
    if existing.scalar_one_or_none() is not None:
        return

    nft = NFT(
        contract_address=nft_contract.address,
        token_id=token_id,
        owner_address=creator,
        creator_address=creator,
        token_uri=token_uri,
        total_royalty_basis_points=total_royalty_bps,
        minted_at_block=event["blockNumber"],
        minted_at_tx_hash=event["transactionHash"].hex(),
    )
    db.add(nft)
    await db.flush()  # get nft.id before inserting splits

    # Pull the actual per-recipient splits from the contract (the Minted
    # event itself doesn't carry the full split list -- see royaltySplitsOf).
    splits = await nft_contract.functions.royaltySplitsOf(token_id).call()
    for recipient, basis_points in splits:
        db.add(
            RoyaltySplit(
                nft_id=nft.id, recipient_address=recipient, basis_points=basis_points
            )
        )

    logger.info("Indexed mint: token %s by %s", token_id, creator)


async def _handle_listed_event(db: AsyncSession, event) -> None:
    args = event["args"]
    listing_id = args["listingId"]

    existing = await db.execute(
        select(Listing).where(Listing.listing_id == listing_id)
    )
    if existing.scalar_one_or_none() is not None:
        return

    listing = Listing(
        listing_id=listing_id,
        nft_contract_address=args["nftContract"],
        token_id=args["tokenId"],
        seller_address=args["seller"],
        price_wei=str(args["price"]),
        status="active",
        listed_at_block=event["blockNumber"],
        listed_at_tx_hash=event["transactionHash"].hex(),
    )
    db.add(listing)
    logger.info("Indexed listing: %s", listing_id)


async def _handle_listing_cancelled_event(db: AsyncSession, event) -> None:
    args = event["args"]
    listing_id = args["listingId"]

    result = await db.execute(select(Listing).where(Listing.listing_id == listing_id))
    listing = result.scalar_one_or_none()
    if listing is not None:
        listing.status = "cancelled"
        logger.info("Indexed listing cancellation: %s", listing_id)


async def _handle_sold_event(db: AsyncSession, event) -> None:
    args = event["args"]
    listing_id = args["listingId"]
    tx_hash = event["transactionHash"].hex()

    existing = await db.execute(select(Sale).where(Sale.sold_at_tx_hash == tx_hash))
    if existing.scalar_one_or_none() is not None:
        return

    result = await db.execute(select(Listing).where(Listing.listing_id == listing_id))
    listing = result.scalar_one_or_none()
    if listing is not None:
        listing.status = "sold"

    sale = Sale(
        listing_id=listing_id,
        nft_contract_address=listing.nft_contract_address if listing else "",
        token_id=listing.token_id if listing else 0,
        seller_address=args["seller"],
        buyer_address=args["buyer"],
        price_wei=str(args["price"]),
        royalty_amount_wei=str(args["royaltyAmount"]),
        marketplace_fee_wei=str(args["marketplaceFeeAmount"]),
        seller_proceeds_wei=str(args["sellerProceeds"]),
        sold_at_block=event["blockNumber"],
        sold_at_tx_hash=tx_hash,
    )
    db.add(sale)

    # Update the NFT's current owner.
    if listing is not None:
        nft_result = await db.execute(
            select(NFT).where(
                NFT.contract_address == listing.nft_contract_address,
                NFT.token_id == listing.token_id,
            )
        )
        nft = nft_result.scalar_one_or_none()
        if nft is not None:
            nft.owner_address = args["buyer"]

    logger.info("Indexed sale: listing %s, tx %s", listing_id, tx_hash)


async def _handle_royalty_distributed_event(db: AsyncSession, event, nft_contract) -> None:
    args = event["args"]
    token_id = args["tokenId"]
    recipients = args["recipients"]
    amounts = args["amounts"]
    tx_hash = event["transactionHash"].hex()

    for recipient, amount in zip(recipients, amounts):
        db.add(
            RoyaltyPayout(
                nft_contract_address=nft_contract.address,
                token_id=token_id,
                sale_tx_hash=tx_hash,
                recipient_address=recipient,
                amount_wei=str(amount),
                paid_at_block=event["blockNumber"],
            )
        )
    logger.info("Indexed royalty distribution: token %s, tx %s", token_id, tx_hash)


async def index_block_range(
    db: AsyncSession,
    nft_contract,
    marketplace_contract,
    from_block: int,
    to_block: int,
    w3,
) -> None:
    """Fetch and process all relevant events in [from_block, to_block]."""

    settings = get_settings()

    logger.info("NFT ADDRESS FROM SETTINGS = %s", settings.royalty_nft_address)
    logger.info("FROM BLOCK = %s", from_block)
    logger.info("TO BLOCK = %s", to_block)

    latest = await w3.eth.block_number
    logger.info("WEB3 LATEST BLOCK = %s", latest)

    # -------------------------
    # RAW LOG CHECK
    # -------------------------
    raw_logs = await w3.eth.get_logs(
        {
            # temporarily NO address filter
            "fromBlock": from_block,
            "toBlock": to_block,
        }
    )

    logger.info("RAW LOGS FOUND = %s", len(raw_logs))
    logger.info("RAW LOGS = %s", raw_logs)

    # -------------------------
    # MINTED EVENTS
    # -------------------------
    try:
        minted_events = await nft_contract.events.Minted.get_logs(
            from_block=from_block,
            to_block=to_block,
        )

        logger.info("MINTED EVENTS = %s", minted_events)

        for event in minted_events:
            await _handle_minted_event(db, event, nft_contract)

    except Exception:
        logger.exception("FAILED TO FETCH MINTED EVENTS")

    # -------------------------
    # ROYALTY EVENTS
    # -------------------------
    try:
        royalty_events = await nft_contract.events.RoyaltyDistributed.get_logs(
            from_block=from_block,
            to_block=to_block,
        )

        for event in royalty_events:
            await _handle_royalty_distributed_event(db, event, nft_contract)

    except Exception:
        logger.exception("FAILED TO FETCH ROYALTY EVENTS")

    # -------------------------
    # MARKETPLACE EVENTS
    # -------------------------
    try:
        listed_events = await marketplace_contract.events.Listed.get_logs(
            from_block=from_block,
            to_block=to_block,
        )

        for event in listed_events:
            await _handle_listed_event(db, event)

    except Exception:
        logger.exception("FAILED TO FETCH LISTED EVENTS")

    try:
        cancelled_events = await marketplace_contract.events.ListingCancelled.get_logs(
            from_block=from_block,
            to_block=to_block,
        )

        for event in cancelled_events:
            await _handle_listing_cancelled_event(db, event)

    except Exception:
        logger.exception("FAILED TO FETCH CANCELLED EVENTS")

    try:
        sold_events = await marketplace_contract.events.Sold.get_logs(
            from_block=from_block,
            to_block=to_block,
        )

        for event in sold_events:
            await _handle_sold_event(db, event)

    except Exception:
        logger.exception("FAILED TO FETCH SOLD EVENTS")

    await db.commit()


async def run_indexer_loop() -> None:
    """
    Long-running loop: poll for new blocks, index any new events, sleep,
    repeat. Intended to be launched as an asyncio.create_task() from the
    app's lifespan handler.
    """
    settings = get_settings()
    logger.info("SETTINGS OBJECT = %s", settings.model_dump())

    # If contract addresses aren't configured yet (e.g. first run before
    # `npm run deploy:local` / `deploy:amoy` has been done), don't crash the
    # whole API -- just log a warning and idle. Note: settings are cached
    # per-process, so editing .env still requires restarting the server;
    # this loop just prevents a hard crash if you start the API before
    # deploying contracts.
    while not settings.royalty_nft_address or not settings.marketplace_address:
        logger.warning(
            "ROYALTY_NFT_ADDRESS and/or MARKETPLACE_ADDRESS not set in .env -- "
            "indexer is idle. Deploy your contracts, set these in .env, and "
            "restart the server to start indexing."
        )
        await asyncio.sleep(settings.indexer_poll_interval_seconds * 5)

    w3 = get_w3()
    nft_contract = get_royalty_nft_contract(w3)
    marketplace_contract = get_marketplace_contract(w3)

    logger.info("Indexer starting. RPC: %s", settings.rpc_url)

    while True:
        try:
            async with AsyncSessionLocal() as db:
                state = await _get_or_create_state(db)
                latest_block = await w3.eth.block_number
                logger.info(
                    "DEBUG: state=%s latest=%s",
                    state.last_processed_block,
                    latest_block,
                )
                if state.last_processed_block >= latest_block:
                    await db.close()
                    await asyncio.sleep(settings.indexer_poll_interval_seconds)
                    continue

                from_block = state.last_processed_block + 1
                to_block = min(
                    from_block + settings.indexer_block_batch_size - 1, latest_block
                )

                await index_block_range(
                    db,
                    nft_contract,
                    marketplace_contract,
                    from_block,
                    to_block,
                    w3
                )

                state.last_processed_block = to_block
                await db.commit()

                logger.info("Indexed blocks %s-%s (latest: %s)", from_block, to_block, latest_block)

        except Exception:
            logger.exception("Indexer loop error -- will retry after poll interval")

        await asyncio.sleep(settings.indexer_poll_interval_seconds)
