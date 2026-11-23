# Lane K: your real Sui wallet, in the phone

**The owner's brief (2026-11-23):** a wallet in the phone that connects to the player's real Sui wallet.

## What's there now (audited)

- **Sign-in:** any Sui Wallet Standard wallet signs a one-time message (`signPersonalMessage` with a nonce), on testnet.
- **On Sui already:** premium looks and trophies are minted to your wallet, and the Lucky Igloo wheel is drawn on Sui
  (server/src/chain.js).
- **Planned in PLAN.md section 9:** passkey and zkLogin (Google) sign-in, so people can play without a wallet app.
- **On hold:** the testnet publish, Walrus testnet uploads and the Cloudflare deploy (owner's hold, still in force).

## Safety rules (non-negotiable)

- The game never asks for, shows, stores or sends a seed phrase or private key. Not in the phone, not in chat, not in a
  form.
- **Every on-chain action is approved in the player's own wallet** (its popup). The game never signs for them and never
  auto-approves.
- **No real-money betting.** Nothing in the game takes SUI (or any token) as a stake. The Lucky Igloo stays a free prize
  wheel.
- **Flakes stay in the game.** They can't be bought with SUI, sold, swapped or sent to other players (the owner's
  earned-only rule).
- **The phone always shows which network** it's on (testnet or mainnet).

## Parts

- [ ] **K1 The Wallet app.**
  - **Not connected:** "Connect your Sui wallet" (the existing Wallet Standard connect), plus passkey and Google sign-in
    once PLAN.md section 9 lands.
  - **Connected:**
    - your address, shortened, with copy;
    - the network badge;
    - your SUI balance (read-only);
    - "Disconnect".
  - **Reading works on any network.** Balances and your NFTs can be read from mainnet even while our own package is on
    testnet, so a player sees their real wallet.
- [ ] **K2 Your Flurry items.** A grid of everything of ours you hold on-chain:
  - trophies;
  - premium looks;
  - Lucky Igloo prizes;
  - later, season badges.

  Each opens a card: what it is, when you got it, and a link to it on a Sui explorer. Tapping a look wears it.
- [ ] **K3 Your NFT gallery, on your igloo wall.**
  - Pick NFTs from your wallet (any collection: Lofi's own, if the player holds some) to hang as framed pictures on your
    igloo's walls, for visitors to see.
  - Read-only: nothing moves out of the wallet.
  - The picks are remembered (lane I).
- [ ] ~~**K4 Holder perks**~~ **Dropped** (the owner decided not to contact the Lofi team). Was: If a player holds a Lofi NFT, a special in-game look and a badge (checked
  read-only from their wallet). A strong hook for a hackathon judged by the Lofi team. See HACKATHON.md: ask them first.
- [ ] **K5 Game activity.** A short history of on-chain things you did in the game (minted a trophy, won a prize), with
  explorer links.
- [ ] ~~**K6 No gas needed**~~ **No** (owner). Players pay their own gas for anything they sign; the server keeps paying
  for what it mints (trophies, looks, prize spins), so most players never need SUI. Was: Sponsored transactions, so new players can mint trophies without holding SUI. The
  game's server pays the gas; the player still approves each one in their wallet. Needs a funded sponsor key on the
  server (never in the client).

## Decided (the owner, 2026-11-23)

1. Mainnet for reading balances and NFTs; testnet for our own items until the publish hold lifts. Yes.
2. Sponsored gas (K6): no.
3. Holder perks (K4): dropped; the Lofi team won't be contacted.

## Files

client/src/ui/phone.js (the Wallet app), client/src/sui/ (new: wallet reads, NFT list, network), server/src/chain.js
(sponsoring, if yes), client/src/game/interior.js (gallery frames).

## Checks

- **Safety:** no code path reads or asks for a key or seed phrase; every transaction goes through the wallet's own
  approval. Checked in review.
- **Wallets:** connect and disconnect with two different wallet apps; balance and NFTs shown correctly on mainnet and
  testnet.
