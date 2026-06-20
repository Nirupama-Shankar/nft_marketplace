"""
Upload endpoints used by the mint flow: the frontend uploads the asset
file first, gets back an ipfs:// URL, then uploads the metadata JSON
(name, description, image URI, attributes) and gets back the URI that's
passed to RoyaltyNFT.mint().

These endpoints don't touch the chain at all -- minting itself happens
client-side via the user's wallet (MetaMask), since that's the only way
the transaction can be signed by the creator, not the backend.
"""

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.services.pinata import (
    PinataError,
    upload_file_to_pinata,
    upload_json_to_pinata,
    resolve_ipfs_uri,
)

router = APIRouter(prefix="/upload", tags=["upload"])

MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024  # 50MB, matches the frontend's stated limit


@router.post("/asset")
async def upload_asset(file: UploadFile = File(...)):
    """Upload an NFT's image/asset file to IPFS. Returns the ipfs:// URI
    and a resolved HTTP gateway URL for immediate preview."""
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="File too large (max 50MB)")

    try:
        ipfs_uri = await upload_file_to_pinata(
            contents, file.filename or "asset", file.content_type or "application/octet-stream"
        )
    except PinataError as e:
        raise HTTPException(status_code=502, detail=str(e))

    return {"ipfs_uri": ipfs_uri, "gateway_url": resolve_ipfs_uri(ipfs_uri)}


@router.post("/metadata")
async def upload_metadata(
    name: str = Form(...),
    description: str = Form(""),
    image_ipfs_uri: str = Form(...),
    category: str = Form(""),
):
    """
    Builds and uploads an ERC-721-standard metadata JSON object to IPFS.
    Returns the ipfs:// URI to pass as RoyaltyNFT.mint()'s `uri` argument.
    """
    metadata = {
        "name": name,
        "description": description,
        "image": image_ipfs_uri,
        "attributes": [{"trait_type": "category", "value": category}] if category else [],
    }

    try:
        ipfs_uri = await upload_json_to_pinata(metadata)
    except PinataError as e:
        raise HTTPException(status_code=502, detail=str(e))

    return {"ipfs_uri": ipfs_uri, "gateway_url": resolve_ipfs_uri(ipfs_uri)}
