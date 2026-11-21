// Open any leaderboards an existing deployment is missing (e.g. Snowball Showdown, added after the first publish),
// without republishing: the package, profiles and other boards stay as they are.
// Reads server/chain/<network>.json, opens what's missing with the GameCap, then updates that file and the
// FLURRY_BOARD_* lines in server/.dev.vars (public ids only; the key is never printed).
// Run: node chain/boards.mjs --network localnet|testnet      (testnet only with the owner's OK)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { Transaction } from '@mysten/sui/transactions';

// every game with a board: [name, lower score is better]
const BOARDS = [
  ['dash', false],
  ['race', true],
  ['sumo', false],
  ['snowball', false],
];

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const network = argv.includes('--network') ? argv[argv.indexOf('--network') + 1] : 'localnet';
const URLS = { localnet: 'http://127.0.0.1:9000', testnet: 'https://fullnode.testnet.sui.io:443' };
if (!URLS[network]) throw new Error(`unknown network ${network}`);

const idsFile = resolve(here, `${network}.json`);
if (!existsSync(idsFile)) throw new Error(`no ${network}.json: publish first (node chain/publish.mjs --network ${network})`);
const ids = JSON.parse(readFileSync(idsFile, 'utf8'));
const devVars = resolve(here, '../.dev.vars');
const vars = readFileSync(devVars, 'utf8');
const keyLine = vars.split(/\r?\n/).find((l) => l.startsWith('SUI_SERVER_KEY='));
if (!keyLine) throw new Error('no SUI_SERVER_KEY in server/.dev.vars');
const signer = Ed25519Keypair.fromSecretKey(decodeSuiPrivateKey(keyLine.slice('SUI_SERVER_KEY='.length).trim()).secretKey);
const me = signer.getPublicKey().toSuiAddress();
if (ids.server && ids.server !== me) throw new Error('this key is not the one that published the deployment (it holds the GameCap)');
const client = new SuiGrpcClient({ baseUrl: URLS[network], network });

ids.boards ??= {};
const missing = BOARDS.filter(([game]) => !ids.boards[game]);
if (!missing.length) {
  console.log(`[boards] ${network}: every board is already open`);
  process.exit(0);
}
for (const [game, lower] of missing) {
  const tx = new Transaction();
  tx.moveCall({ target: `${ids.package}::board::open`, arguments: [tx.object(ids.gameCap), tx.pure.string(game), tx.pure.bool(lower), tx.pure.u64(20)] });
  tx.setSender(me);
  const res = await client.core.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, objectTypes: true } });
  const t = res.Transaction ?? res.FailedTransaction ?? res;
  if (!(t.effects?.status?.success ?? t.status?.success)) throw new Error(`opening ${game} failed: ${JSON.stringify(t.effects?.status ?? t.status)}`);
  await client.core.waitForTransaction({ digest: t.digest });
  const board = (t.effects?.changedObjects ?? []).find((o) => o.idOperation === 'Created' && t.objectTypes?.[o.objectId]?.endsWith('::board::Board'));
  if (!board) throw new Error(`no new board in ${t.digest}`);
  ids.boards[game] = board.objectId;
  console.log(`[boards] opened ${game}: ${board.objectId} (${t.digest})`);
}
writeFileSync(idsFile, `${JSON.stringify(ids, null, 2)}\n`);

// keep server/.dev.vars in step (only while it points at this deployment)
if (vars.includes(`FLURRY_PACKAGE=${ids.package}`)) {
  const env = Object.fromEntries(BOARDS.map(([game]) => [`FLURRY_BOARD_${game.toUpperCase()}`, ids.boards[game]]));
  const kept = vars.split(/\r?\n/).filter((l) => l && !Object.keys(env).some((k) => l.startsWith(`${k}=`)));
  writeFileSync(devVars, `${[...kept, ...Object.entries(env).map(([k, v]) => `${k}=${v}`)].join('\n')}\n`);
  console.log('[boards] server/.dev.vars updated: restart the server to pick them up');
} else {
  console.log(`[boards] server/.dev.vars points at another deployment: left alone`);
}
