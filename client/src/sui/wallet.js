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

// contract (plan/README.md): message = "Flurry Town sign-in: <nonce>". The server issues the nonce, checks the
// signature and returns a session token. If the server can't be reached, play continues offline (nothing saved).
export async function signIn(wallet, account, fetchJSON) {
  let nonce = null;
  try {
    ({ nonce } = await fetchJSON(`/auth/nonce?addr=${account.address}`));
  } catch {
    nonce = null;
  }
  const message = new TextEncoder().encode(`Flurry Town sign-in: ${nonce ?? newNonce()}`);
  const out = await wallet.features['sui:signPersonalMessage'].signPersonalMessage({ message, account, chain: CHAIN });
  if (!nonce) return { address: account.address, token: null, offline: true };
  const { token } = await fetchJSON('/auth/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ addr: account.address, nonce, signature: out.signature }),
  });
  return { address: account.address, token, offline: false };
}

export const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
