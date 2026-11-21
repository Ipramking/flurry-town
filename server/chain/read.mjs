// Read Flurry Town's on-chain state straight from Sui (no indexer): players, each board's top entries.
// Calls the Move read functions in a simulated transaction and decodes the return values.
// Run: node chain/read.mjs --network localnet|testnet
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const network = argv[argv.indexOf('--network') + 1] ?? 'localnet';
const ids = JSON.parse(readFileSync(resolve(here, `${network}.json`), 'utf8'));
const url = network === 'localnet' ? 'http://127.0.0.1:9000' : 'https://fullnode.testnet.sui.io:443';
const client = new SuiGrpcClient({ baseUrl: url, network });

async function call(build) {
  const tx = new Transaction();
  tx.setSender(ids.server);
  build(tx);
  const res = await client.core.simulateTransaction({ transaction: tx, include: { commandResults: true } });
  const t = res.Transaction ?? res.FailedTransaction ?? res;
  return res.commandResults ?? t.commandResults ?? [];
}
const u64 = (r) => BigInt(bcs.u64().parse(Uint8Array.from(r.bcs)));

const players = await call((tx) => tx.moveCall({ target: `${ids.package}::town::players`, arguments: [tx.object(ids.town)] }));
console.log(`[read] ${network} package ${ids.package}`);
console.log(`[read] players with a profile: ${u64(players[0].returnValues[0])}`);
for (const [game, id] of Object.entries(ids.boards)) {
  const len = Number(u64((await call((tx) => tx.moveCall({ target: `${ids.package}::board::length`, arguments: [tx.object(id)] })))[0].returnValues[0]));
  const rows = [];
  for (let i = 0; i < Math.min(len, 5); i++) {
    const r = (await call((tx) => tx.moveCall({ target: `${ids.package}::board::entry`, arguments: [tx.object(id), tx.pure.u64(i)] })))[0].returnValues;
    rows.push(`${i + 1}. ${bcs.Address.parse(Uint8Array.from(r[0].bcs)).slice(0, 10)}… ${u64(r[1])}${bcs.String.parse(Uint8Array.from(r[2].bcs)) ? ' (replay)' : ''}`);
  }
  console.log(`[read] ${game} board: ${len} entr${len === 1 ? 'y' : 'ies'}${rows.length ? `: ${rows.join(' | ')}` : ''}`);
}
