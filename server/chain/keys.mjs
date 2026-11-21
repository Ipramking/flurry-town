// Make (once) the server's Sui key: the GameCap holder that writes verified results on-chain and pays the gas.
// It goes straight into server/.dev.vars as SUI_SERVER_KEY and is never printed. Only the public address is shown.
// For production: `npx wrangler secret put SUI_SERVER_KEY` with the same value (paste it there, never in chat).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';

const file = new URL('../.dev.vars', import.meta.url);
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const line = text.split(/\r?\n/).find((l) => l.startsWith('SUI_SERVER_KEY='));
let kp;
if (line) {
  kp = Ed25519Keypair.fromSecretKey(decodeSuiPrivateKey(line.slice('SUI_SERVER_KEY='.length).trim()).secretKey);
  console.log('server key already set');
} else {
  kp = new Ed25519Keypair();
  writeFileSync(file, `${text.replace(/\s*$/, '')}\nSUI_SERVER_KEY=${kp.getSecretKey()}\n`);
  console.log('new server key written to server/.dev.vars (not printed)');
}
console.log(`server address: ${kp.getPublicKey().toSuiAddress()}`);
