"""
Shared async web3.py client and contract instances, used by both the
indexer and any routes that need to read on-chain state directly (e.g.
royaltyInfo() previews before a sale).
"""

import json
from pathlib import Path
from functools import lru_cache

from web3 import AsyncWeb3
from web3.contract import AsyncContract

from app.config import get_settings

ABI_DIR = Path(__file__).resolve().parent.parent / "abi"


def _load_abi(filename: str) -> list[dict]:
    with open(ABI_DIR / filename) as f:
        return json.load(f)


@lru_cache
def get_w3() -> AsyncWeb3:
    settings = get_settings()
    return AsyncWeb3(AsyncWeb3.AsyncHTTPProvider(settings.rpc_url))


def get_royalty_nft_contract(w3: AsyncWeb3 | None = None) -> AsyncContract:
    settings = get_settings()
    w3 = w3 or get_w3()
    abi = _load_abi("RoyaltyNFT.json")
    address = w3.to_checksum_address(settings.royalty_nft_address)
    return w3.eth.contract(address=address, abi=abi)


def get_marketplace_contract(w3: AsyncWeb3 | None = None) -> AsyncContract:
    settings = get_settings()
    w3 = w3 or get_w3()
    abi = _load_abi("Marketplace.json")
    address = w3.to_checksum_address(settings.marketplace_address)
    return w3.eth.contract(address=address, abi=abi)
