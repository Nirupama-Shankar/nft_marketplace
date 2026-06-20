"""
Centralized application configuration.

All values come from environment variables (loaded from a .env file in
development). Nothing here should be hardcoded for production secrets --
see .env.example for the full list of variables you need to set.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # --- Database ---
    database_url: str = (
        "postgresql+asyncpg://postgres:postgres@localhost:5432/nft_marketplace"
    )

    # --- Blockchain ---
    rpc_url: str = "http://127.0.0.1:8545"
    chain_id: int = 31337  # Hardhat local network by default; 80002 for Amoy

    royalty_nft_address: str = ""
    marketplace_address: str = ""

    # Block to start indexing from. Set this to the deployment block of your
    # contracts when you deploy to Amoy, so the indexer doesn't have to
    # crawl the entire chain history.
    indexer_start_block: int = 0

    # How often (in seconds) the indexer polls for new blocks.
    indexer_poll_interval_seconds: float = 4.0

    # How many blocks to scan per get_logs call. Public RPC providers often
    # cap this (e.g. 2000-10000 blocks per request).
    indexer_block_batch_size: int = 2000

    # --- Pinata (IPFS pinning) ---
    pinata_jwt: str = ""
    pinata_gateway_url: str = "https://gateway.pinata.cloud/ipfs"

    # --- App ---
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]
    environment: str = "development"


@lru_cache
def get_settings() -> Settings:
    return Settings()
