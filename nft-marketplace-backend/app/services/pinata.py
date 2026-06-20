"""
Pinata IPFS integration. Handles pinning uploaded image/asset files and
NFT metadata JSON to IPFS via Pinata's REST API.

Docs: https://docs.pinata.cloud/
"""

import httpx

from app.config import get_settings

PINATA_API_BASE = "https://api.pinata.cloud"


class PinataError(Exception):
    pass


async def upload_file_to_pinata(file_bytes: bytes, filename: str, content_type: str) -> str:
    """
    Uploads a raw file (e.g. an NFT's image) to Pinata and returns its
    ipfs:// URI.
    """
    settings = get_settings()
    if not settings.pinata_jwt:
        raise PinataError(
            "PINATA_JWT is not set. Add it to your .env file -- see README."
        )

    async with httpx.AsyncClient(timeout=60.0) as client:
        files = {"file": (filename, file_bytes, content_type)}
        response = await client.post(
            f"{PINATA_API_BASE}/pinning/pinFileToIPFS",
            headers={"Authorization": f"Bearer {settings.pinata_jwt}"},
            files=files,
        )
        if response.status_code != 200:
            raise PinataError(f"Pinata upload failed: {response.status_code} {response.text}")

        data = response.json()
        cid = data["IpfsHash"]
        return f"ipfs://{cid}"


async def upload_json_to_pinata(metadata: dict) -> str:
    """
    Uploads an NFT metadata JSON object to Pinata and returns its ipfs://
    URI. This is the URI you pass to RoyaltyNFT.mint()'s `uri` parameter.
    """
    settings = get_settings()
    if not settings.pinata_jwt:
        raise PinataError(
            "PINATA_JWT is not set. Add it to your .env file -- see README."
        )

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"{PINATA_API_BASE}/pinning/pinJSONToIPFS",
            headers={"Authorization": f"Bearer {settings.pinata_jwt}"},
            json={"pinataContent": metadata},
        )
        if response.status_code != 200:
            raise PinataError(f"Pinata metadata upload failed: {response.status_code} {response.text}")

        data = response.json()
        cid = data["IpfsHash"]
        return f"ipfs://{cid}"


def resolve_ipfs_uri(uri: str) -> str:
    """
    Converts an ipfs:// URI into an HTTP(S) URL via the configured Pinata
    gateway, so the frontend can actually load it as an <img src>.
    """
    settings = get_settings()
    if uri.startswith("ipfs://"):
        cid_path = uri[len("ipfs://"):]
        return f"{settings.pinata_gateway_url}/{cid_path}"
    return uri
