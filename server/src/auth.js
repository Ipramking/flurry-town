// Sign-in: stateless nonces (HMAC, 10-minute life), Sui personal-message signature check, HMAC session tokens.
// Message format is the contract in plan/README.md: "Flurry Town sign-in: <nonce>". No gas, no keys ever sent.
const enc = new TextEncoder();
const NONCE_TTL = 10 * 60 * 1000;
const TOKEN_TTL = 24 * 60 * 60 * 1000;

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

function same(a, b) {
  const x = enc.encode(String(a));
  const y = enc.encode(String(b));
  if (x.length !== y.length) return false;
  return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(x, y) : x.every((v, i) => v === y[i]);
}

export const isAddress = (a) => /^0x[0-9a-fA-F]{64}$/.test(String(a));

export async function issueNonce(secret, addr) {
  const ts = Date.now().toString(36);
  const rnd = b64u(crypto.getRandomValues(new Uint8Array(9)));
  return `${ts}.${rnd}.${await hmac(secret, `nonce|${addr.toLowerCase()}|${ts}|${rnd}`)}`;
}

export async function checkNonce(secret, addr, nonce) {
  const [ts, rnd, mac] = String(nonce).split('.');
  if (!ts || !rnd || !mac) return false;
  if (Date.now() - parseInt(ts, 36) > NONCE_TTL) return false;
  return same(mac, await hmac(secret, `nonce|${addr.toLowerCase()}|${ts}|${rnd}`));
}

export async function signToken(secret, payload) {
  const body = b64u(enc.encode(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL })));
  return `${body}.${await hmac(secret, `tok|${body}`)}`;
}

export async function readToken(secret, token) {
  if (!token || !secret) return null;
  const [body, mac] = String(token).split('.');
  if (!body || !mac || !same(mac, await hmac(secret, `tok|${body}`))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64u(body)));
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

// Regular keys verify offline. zkLogin accounts (e.g. social login wallets) need a network check on testnet.
export async function verifySignIn(addr, nonce, signature) {
  const { verifyPersonalMessageSignature } = await import('@mysten/sui/verify');
  const message = enc.encode(`Flurry Town sign-in: ${nonce}`);
  try {
    await verifyPersonalMessageSignature(message, signature, { offline: true, address: addr });
    return true;
  } catch (e) {
    if (!/zk/i.test(String(e?.message ?? e))) throw new Error('signature check failed');
  }
  const { SuiGraphQLClient } = await import('@mysten/sui/graphql');
  const client = new SuiGraphQLClient({ url: 'https://graphql.testnet.sui.io/graphql', network: 'testnet' });
  await verifyPersonalMessageSignature(message, signature, { client, address: addr });
  return true;
}
