# NFT marketplace — frontend

React + TypeScript frontend for the royalty-enforcing NFT marketplace.

## Stack

- Vite + React 19 + TypeScript
- wagmi v3 + viem — wallet connection and contract calls
- React Router — Browse / Mint / Creator dashboard / NFT detail pages
- Tailwind CSS v4
- Chart.js (via react-chartjs-2) — royalty earnings chart on the creator dashboard
- TanStack Query — server-state caching for backend API calls

## Architecture: who does what

- **Minting and buying happen client-side**, signed by the user's own
  wallet via wagmi's `useWriteContract`. The backend never touches these
  transactions — it can't, since it doesn't hold any private keys. This is
  a deliberate security boundary (see the backend README for more).
- **Browsing, search, and analytics** are served by the FastAPI backend,
  which gets its data from the indexer watching the chain. The frontend
  never reads the chain directly for these — it'd be slow and you can't
  efficiently search/filter raw event logs.
- **File and metadata uploads** go through the backend's `/upload/asset`
  and `/upload/metadata` endpoints, which pin to IPFS via Pinata. The
  frontend never talks to Pinata directly — keeping the Pinata JWT secret
  server-side, not embedded in client-side JS.

## First-time setup

```bash
cd frontend
npm install
cp .env.example .env
```

Edit `.env`:
- `VITE_ROYALTY_NFT_ADDRESS` / `VITE_MARKETPLACE_ADDRESS` — fill in after
  deploying your contracts (see `contracts/README.md`).
- `VITE_API_BASE_URL` — your running FastAPI backend's URL (default
  `http://localhost:8000` matches the backend's default `uvicorn` port).

## Running

```bash
npm run dev
```

Visit `http://localhost:5173`. You'll need:
1. The `contracts/` package's local Hardhat node running (`npm run node`)
   with contracts deployed (`npm run deploy:local`).
2. The `backend/` FastAPI server running (`uvicorn app.main:app --reload`).
3. MetaMask (or another injected wallet) installed in your browser, with
   a custom network added for `http://127.0.0.1:8545`, chain ID `31337`.
   Import one of the test private keys Hardhat prints out when you run
   `npm run node` to get test ETH.

## Project structure

```
src/
  abi/                       # contract ABIs (copied from backend/contracts)
  components/
    Navbar.tsx
    WalletConnectButton.tsx
    NftCard.tsx
    RoyaltySplitBuilder.tsx  # the multi-collaborator royalty slider UI
  config/
    wagmi.ts                 # chain definitions + wagmi config
    contracts.ts             # contract addresses + ABI exports, from .env
  hooks/
    useMintNft.ts             # mint() write + confirmation hook
    useMarketplace.ts         # approve / listItem / buyItem hooks
  lib/
    api.ts                    # typed FastAPI client
    format.ts                 # wei→ETH, address shortening, IPFS URL resolution
  pages/
    BrowsePage.tsx
    MintPage.tsx
    CreatorDashboardPage.tsx
    NftDetailPage.tsx
```

## Design notes for your project report

- The royalty split builder lets a creator allocate a single token's total
  royalty (0–25%, via the on-chain hard cap in `RoyaltyNFT.sol`) across up
  to 4 collaborators with live-updating sliders, matching the
  `RoyaltySplit[]` structure the smart contract expects directly — no
  translation layer needed between UI state and the mint transaction.
- The creator dashboard's "royalty stream" feed and earnings-by-work chart
  both read from `GET /royalties/dashboard/{address}`, which the backend
  computes by aggregating indexed `RoyaltyDistributed` events — this is the
  concrete demonstration that royalties are enforced and trackable
  end-to-end, not just a contract feature nobody can see the effect of.
