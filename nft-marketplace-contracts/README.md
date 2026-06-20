# NFT marketplace — smart contracts

Solidity contracts for the royalty-enforcing NFT marketplace.

## Stack

- Hardhat 2 (TypeScript)
- OpenZeppelin Contracts v5 (ERC-721, ERC-2981, ReentrancyGuard, Ownable)
- Solidity 0.8.24
- Target network: Polygon Amoy testnet (chain id 80002)

## Contracts

- **`RoyaltyNFT.sol`** — ERC-721 token with EIP-2981 royalties. Unlike the
  standard single-recipient EIP-2981 reference implementation, this supports
  splitting a token's royalty across multiple collaborators at mint time
  (e.g. 70% to the lead creator, 30% to a collaborator). Uses a pull-payment
  pattern (`pendingWithdrawals` + `withdraw()`) so one broken recipient can
  never block payouts to everyone else.
- **`Marketplace.sol`** — fixed-price listing/buying contract. On every sale
  it automatically calculates and pays out the EIP-2981 royalty, a
  marketplace fee, and the seller's remaining proceeds, all in one
  transaction. A seller cannot complete a sale without the royalty being
  paid — that's the core thing this project demonstrates.

## First-time setup

```bash
cd contracts
npm install
cp .env.example .env
```

You don't need to fill in `.env` yet for local development — only for
deploying to Polygon Amoy later.

## Day-to-day commands

```bash
npm run compile        # compile contracts (run this first!)
npm test                # run the test suite
npm run node             # start a local Hardhat blockchain (keep running in its own terminal)
npm run deploy:local    # deploy to the local node (in a second terminal)
```

`npm run compile` will download the Solidity compiler binary the first time
you run it — make sure you have an internet connection for that one-time
step.

## Deploying to Polygon Amoy (testnet)

1. Get a free Amoy RPC URL from [Alchemy](https://www.alchemy.com/) or
   [Infura](https://www.infura.io/), or just use the public RPC already set
   as the default in `.env.example`.
2. Create a **throwaway** wallet for development (never use your main
   wallet's private key in a `.env` file). Export its private key into
   `PRIVATE_KEY` in your `.env`.
3. Get free testnet POL from the
   [Polygon faucet](https://faucet.polygon.technology/) (select Amoy).
4. Deploy:
   ```bash
   npm run deploy:amoy
   ```
5. Note the two contract addresses it prints out — you'll need them for the
   backend and frontend `.env` files.

## Architecture notes for your project report

- **Royalty enforcement**: `Marketplace.buyItem()` reads `royaltyInfo()` via
  EIP-2981 and pays it out *atomically* with the sale — there's no
  off-chain trust step where a marketplace could choose to skip royalties.
- **Multi-recipient splits**: handled by `RoyaltyNFT`, not by `Marketplace`
  — this keeps the marketplace contract generic enough to work with any
  EIP-2981-compliant NFT contract, not just this project's own token.
- **Security patterns used**: pull-payment withdrawals (royalty payouts),
  checks-effects-interactions ordering, `ReentrancyGuard` on `buyItem()`,
  custom errors instead of revert strings (cheaper gas), hard caps on both
  royalty (25%) and marketplace fee (10%) to prevent a malicious or buggy
  configuration from taking an unreasonable cut.
