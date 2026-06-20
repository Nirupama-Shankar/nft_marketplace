# NFT marketplace — backend

FastAPI backend with a built-in blockchain event indexer, PostgreSQL
storage, and Pinata (IPFS) integration for NFT assets and metadata.

## Stack

- FastAPI (async) + Uvicorn
- SQLAlchemy 2.0 (async, asyncpg driver) + Alembic migrations
- web3.py 7.x (async) — polls the chain for contract events
- PostgreSQL
- Pinata for IPFS pinning

## Architecture

The **indexer** is a background asyncio task that starts alongside the API
server (see `app/main.py`'s `lifespan` handler — no separate worker process
needed for a project this size). It polls your deployed contracts for
`Minted`, `RoyaltyDistributed`, `Listed`, `ListingCancelled`, and `Sold`
events, and writes them into PostgreSQL. The REST API then serves entirely
from that database — it never reads the chain directly on a request, which
is what keeps the browse page and dashboard fast.

**Important**: minting and buying NFTs happens **client-side**, signed by
the user's own wallet (MetaMask) in the frontend — not through this
backend. The backend only reads chain state (via the indexer) and handles
off-chain concerns (IPFS uploads, search/filter, analytics). This is a
deliberate security boundary: the backend should never hold a private key
that can move users' funds or assets.

## First-time setup

### 1. Install PostgreSQL and create a database

```bash
# macOS (Homebrew)
brew install postgresql@16
brew services start postgresql@16
createdb nft_marketplace
```

### 2. Install Python dependencies

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # on Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:
- `DATABASE_URL` — update the username/password if your local Postgres
  setup differs from the default.
- `RPC_URL` / `CHAIN_ID` — `http://127.0.0.1:8545` / `31337` for local
  Hardhat, or your Amoy RPC URL / `80002` once you deploy there.
- `ROYALTY_NFT_ADDRESS` / `MARKETPLACE_ADDRESS` — leave blank for now; fill
  these in after you deploy the contracts (see the `contracts/` package).
- `PINATA_JWT` — get one free from https://app.pinata.cloud/developers/api-keys

### 4. Run database migrations

```bash
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
```

### 5. Start the server

```bash
uvicorn app.main:app --reload
```

Visit `http://localhost:8000/docs` for interactive API docs (Swagger UI).

## Connecting to your deployed contracts

1. In the `contracts/` package, run `npm run deploy:local` (with
   `npm run node` running in another terminal) or `npm run deploy:amoy`.
2. Copy the two printed contract addresses into this backend's `.env`:
   `ROYALTY_NFT_ADDRESS` and `MARKETPLACE_ADDRESS`.
3. Restart the backend (`.env` is only read at startup). The indexer will
   log a warning and idle until both addresses are set — check the server
   logs to confirm it picked them up and started indexing.

## API overview

| Endpoint | Purpose |
|---|---|
| `GET /nfts` | Browse/search/filter NFTs |
| `GET /nfts/{id}` | Get one NFT with its royalty splits |
| `GET /listings` | Active/sold/cancelled marketplace listings |
| `GET /sales` | Sale history |
| `GET /royalties/dashboard/{address}` | Creator dashboard data (total earned, recent payouts, earnings by NFT) |
| `GET /royalties/payouts` | Global recent royalty payout feed |
| `POST /upload/asset` | Upload an NFT image/file to IPFS via Pinata |
| `POST /upload/metadata` | Upload NFT metadata JSON to IPFS via Pinata |

Full interactive docs at `/docs` once the server is running.

## Project structure

```
app/
  abi/              # contract ABIs (extracted from contracts/ build output)
  models/           # SQLAlchemy models (NFT, Listing, Sale, RoyaltyPayout, ...)
  schemas/          # Pydantic response schemas
  routers/          # FastAPI route handlers
  services/
    indexer.py      # the background event-indexing loop
    web3_client.py  # web3.py contract instances
    pinata.py       # IPFS upload/pin helpers
  config.py         # environment-based settings
  database.py       # async SQLAlchemy engine/session
  main.py           # app entrypoint, lifespan-managed indexer task
migrations/         # Alembic migration scripts
```

## Notes for your project report

- **Why an indexer instead of querying the chain directly per-request**:
  RPC calls are slow and rate-limited, especially against public testnet
  endpoints. Indexing into Postgres once and serving reads from there is
  the standard pattern used by real NFT marketplaces (OpenSea, etc.) and
  is what makes search/filter/pagination possible at all — you can't
  efficiently "search NFTs by name" directly against chain logs.
- **Crash recovery**: the indexer persists `last_processed_block` after
  each batch (`indexer_state` table), so a restart resumes exactly where
  it left off rather than re-scanning the whole chain or silently missing
  blocks.
- **Why minting/buying isn't a backend endpoint**: those operations move
  real assets and (on a real network) real money, and must be signed by
  the user's own wallet. A backend endpoint that could sign transactions
  on a user's behalf would mean the backend holds custody of private keys
  — a major security anti-pattern this project deliberately avoids.
