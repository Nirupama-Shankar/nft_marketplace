"""
FastAPI application entrypoint.

Starts the background indexer task on startup (via the lifespan context
manager) so it runs alongside the API server in the same process -- simple
and sufficient for a final year project. The indexer task is cancelled
cleanly on shutdown.
"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import nfts, listings, royalties, uploads
from app.services.indexer import run_indexer_loop

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app")


@asynccontextmanager
async def lifespan(app: FastAPI):
    indexer_task = asyncio.create_task(run_indexer_loop())
    logger.info("Indexer background task started")
    yield
    indexer_task.cancel()
    try:
        await indexer_task
    except asyncio.CancelledError:
        pass
    logger.info("Indexer background task stopped")


settings = get_settings()

app = FastAPI(
    title="NFT Marketplace API",
    description="Backend for the royalty-enforcing NFT marketplace.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(nfts.router)
app.include_router(listings.router)
app.include_router(royalties.router)
app.include_router(uploads.router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
