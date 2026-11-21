// Sui wallets through the Wallet Standard (Slush and any other Sui wallet), no React needed.
// Sign-in = signPersonalMessage (no gas, no transaction). Keys never leave the wallet.
import { getWallets } from '@mysten/wallet-standard';

export const CHAIN = 'sui:testnet'; // owner: testnet first

export function suiWallets() {
  return getWallets()
    .get()
    .filter((w) => w.features['standard:connect'] && w.features['sui:signPersonalMessage']);
}

export function onWalletsChanged(cb) {
  const api = getWallets();
  const off1 = api.on('register', cb);
  const off2 = api.on('unregister', cb);
  return () => {
    off1();
    off2();
  };
}

export async function connect(wallet) {
  const res = await wallet.features['standard:connect'].connect();
  const account = res?.accounts?.[0] ?? wallet.accounts?.[0];
  if (!account) throw new Error('The wallet did not share an account.');
  return account;
}

export function newNonce() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// contract (plan/README.md): message = "Flurry Town sign-in: <nonce>"; the server issues the nonce from M2
export async function signIn(wallet, account, nonce = newNonce()) {
  const message = new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`);
  const out = await wallet.features['sui:signPersonalMessage'].signPersonalMessage({ message, account, chain: CHAIN });
  let verified = false;
  try {
    // M1 sanity check in the browser; the server re-verifies for real from M2 (zkLogin needs a client there)
    const { verifyPersonalMessageSignature } = await import('@mysten/sui/verify');
    await verifyPersonalMessageSignature(message, out.signature, { address: account.address });
    verified = true;
  } catch {
    verified = false;
  }
  return { address: account.address, nonce, signature: out.signature, verified };
}

export const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
