# Lane E: Sui

This lane lives in `client/src/sui/` and `move/flurry/`. Read the Auth and Sui package contracts in `../README.md` first.

## E1 Wallet connect (M1)
- [x] Sui Wallet Standard directly (`@mysten/wallet-standard`, no React): Slush and other Sui wallets through one button
- [x] network config: `sui:testnet`
- [ ] tested with a real wallet (owner's browser)

## E2 Sign-in (M1)
- [x] signPersonalMessage per the contract, no gas. The browser checks the signature as a sanity check (`@mysten/sui` 3.x)
- [ ] the server issues the nonce and verifies the signature (M2, with D2)

## E3 Move package `move/flurry` (M5)
- [ ] install the Sui CLI
- [ ] `Trophy` (key only, can't be transferred), `AdminCap`, mint function, events
- [ ] unit tests (`sui move test`)
- [ ] publish to testnet and record the Package ID in the README

## E4 Gasless for players (M5)
- [ ] the server mints trophies with the AdminCap (server pays gas), or sponsored transactions. Decided by open question 4

## E5 Holder perks (Could)
- [ ] read the $LOFI balance or Mystic Yetis ownership and grant a cosmetic perk

## E6 Key hygiene (before E3)
- [ ] fresh deployer key, generated after the 2026-11-14 compromise. Never commit keystores
- [ ] fresh, empty test wallet for playtests
