# nexus — royalty-enforcing NFT marketplace

Nexus is a full-stack NFT marketplace built to ensure creators continue
earning from their work, even after it is resold. Unlike many NFT
platforms where royalties depend on marketplace policies, Nexus enforces
royalty payments directly through smart contracts.

The platform supports NFT minting, buying, selling, and automatic royalty
distribution, while also providing creators with a dashboard to track
their earnings in real time.

Built with Solidity, FastAPI, PostgreSQL, React, and IPFS.

![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity)
![Hardhat](https://img.shields.io/badge/Hardhat-2.x-FFF100?logo=hardhat&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![wagmi](https://img.shields.io/badge/wagmi-v3-1A1B1F)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Why this project

Many NFT marketplaces advertise creator royalties, but in practice those
royalties often depend on the marketplace enforcing them. If an NFT is
resold elsewhere, creators may receive nothing.

Nexus was built to solve this problem by moving royalty enforcement into
the smart contract layer itself. Every sale processed through the
marketplace automatically calculates and distributes royalties before the
transaction is completed.

The project also supports collaborative creators. When an NFT is minted,
royalties can be split among multiple contributors, allowing artists,
designers, musicians, and producers to share earnings transparently.

## Architecture

```
┌─────────────────────-┐
│   Polygon Amoy /     │   RoyaltyNFT.sol  (ERC-721 + EIP-2981 + splits)
│   local Hardhat node │   Marketplace.sol (listing, escrow, royalty payout)
└──────────┬───────────┘
           │ events (Minted, Listed, Sold, RoyaltyDistributed)
           ▼
┌─────────────────────┐
│   FastAPI backend   │   Background indexer → PostgreSQL
│   (Python, async)   │   REST API for browse/search/analytics
│                     │   Pinata (IPFS) upload endpoints
└──────────┬──────────┘
           │ REST (JSON)
           ▼
┌─────────────────────┐
│   React frontend    │   Browse · Mint · Creator dashboard · NFT detail
│   (wagmi + viem)    │   Minting/buying signed client-side via wallet
└─────────────────────┘
```

**Key design decision**: minting and buying are signed **client-side** by
the user's own wallet (MetaMask). The backend never holds a private key
that can move funds or assets that is, it only reads chain state (via the
indexer) and handles off-chain concerns like search, analytics, and IPFS
uploads.

## Tech stack

| Layer | Technology |
|---|---|
| Smart contracts | Solidity 0.8.24, Hardhat 2, OpenZeppelin Contracts v5 |
| Backend | FastAPI (async), SQLAlchemy 2.0 + Alembic, web3.py 7, PostgreSQL |
| Frontend | React 19, TypeScript, wagmi v3 + viem, Tailwind CSS v4, Chart.js |
| Storage | IPFS via Pinata (images + metadata) |
| Target network | Polygon Amoy testnet (local Hardhat node for development) |

## Project Structure

The application is organized into three main components:

- **Smart Contracts** – Handles NFT ownership, royalty logic, listings, and sales.
- **Backend** – Indexes blockchain events, stores marketplace data, and exposes REST APIs.
- **Frontend** – Provides the user interface for minting, browsing, buying, and tracking royalties.

```text
nft-marketplace/
├── nft-marketplace-contracts
├── nft-marketplace-backend
└── nft-marketplace-frontend
```


## Features

- **On-chain royalty enforcement** — `Marketplace.buyItem()` reads
  `royaltyInfo()` via EIP-2981 and pays it out atomically with every sale
- **Multi-collaborator royalty splits** — up to 4 recipients per NFT, set
  at mint time, with a live slider UI in the frontend
- **Pull-payment withdrawals** — royalty recipients withdraw their own
  earnings, so one broken/malicious address can never block payouts to
  everyone else
- **Background event indexer** — watches the chain and writes to
  PostgreSQL, with crash recovery (resumes from the last processed block)
- **Creator dashboard** — live royalty stream feed and an earnings-by-work
  chart, sourced entirely from indexed on-chain events
- **IPFS-backed assets** — images and metadata pinned via Pinata, not a
  centralized file server
- Hard caps baked into the contracts: 25% max royalty, 10% max marketplace
  fee, preventing misconfiguration from taking an unreasonable cut


## Getting started

You'll run three things in parallel, each in its own terminal.

### 1. Smart contracts

```bash
cd contracts
npm install
npx hardhat compile
npm test                # run the test suite
npm run node             # terminal A: start a local blockchain — leave running
```

In a second terminal:

```bash
npm run deploy:local     # terminal B: deploy contracts to the local node
```

Copy the two printed contract addresses (`RoyaltyNFT` and `Marketplace`) —
you'll need them in the next two steps.

### 2. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env`:
- `DATABASE_URL` — your local PostgreSQL connection string
- `ROYALTY_NFT_ADDRESS` / `MARKETPLACE_ADDRESS` — from step 1
- `PINATA_JWT` — free from [pinata.cloud](https://app.pinata.cloud/developers/api-keys)

```bash
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
uvicorn app.main:app --reload     # terminal C: leave running
```

API docs at `http://localhost:8000/docs`.

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env
```

Edit `.env`:
- `VITE_ROYALTY_NFT_ADDRESS` / `VITE_MARKETPLACE_ADDRESS` — from step 1
- `VITE_API_BASE_URL` — `http://localhost:8000` (matches step 2's default)

```bash
npm run dev     # terminal D
```

Visit `http://localhost:5173`.

### 4. Connect your wallet

1. Install [MetaMask](https://metamask.io/).
2. Add a custom network: RPC URL `http://127.0.0.1:8545`, Chain ID `31337`.
3. Import one of the test account private keys printed when you ran
   `npm run node` in step 1 — these come pre-loaded with 10,000 test ETH.
4. Connect in the app and start minting.

## Testing

```bash
cd contracts && npm test
```

Covers minting, royalty-split validation, royalty distribution math,
listing, buying, and the full payment-split-on-sale flow (royalty +
marketplace fee + seller proceeds).

## Deploying to Polygon Amoy (testnet)

See [`contracts/README.md`](./contracts/README.md#deploying-to-polygon-amoy-testnet)
for the full walkthrough — get a free Amoy RPC URL, fund a throwaway
wallet from the [Polygon faucet](https://faucet.polygon.technology/), and
run `npm run deploy:amoy`. Update both the backend's and frontend's `.env`
files with the new contract addresses and `RPC_URL` / `CHAIN_ID` afterward.

## License

MIT
