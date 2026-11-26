// Publish the Flurry Town Move package and set the town up on-chain:
// - publish move/flurry (the server key keeps the UpgradeCap, AdminCap and GameCap)
// - open the leaderboards (dash: points, race: time, sumo: wins)
// - set up how wallets show trophies and cosmetics (Display V2), if the network has the display registry
// - stock the cosmetics shop (prices in Flakes)
// - write every id to server/chain/<network>.json (ids are public; the key is never printed)
// Run: node chain/publish.mjs --network localnet|testnet      (testnet only with the owner's OK)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { requestSuiFromFaucetV2 } from '@mysten/sui/faucet';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { Transaction } from '@mysten/sui/transactions';
import { CATALOG } from '../../shared/cosmetics.js';
import { PRIZES } from '../../shared/lucky.js';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const network = argv[argv.indexOf('--network') + 1] ?? 'localnet';
const NETS = {
  localnet: { url: 'http://127.0.0.1:9000', faucet: 'http://127.0.0.1:9123' },
  testnet: { url: 'https://fullnode.testnet.sui.io:443', faucet: null },
};
if (!NETS[network]) throw new Error(`unknown network ${network}`);
const SUI = process.env.SUI_BIN ?? resolve(process.env.USERPROFILE ?? process.env.HOME, '.sui-cli/bin/sui.exe');

const vars = readFileSync(resolve(here, '../.dev.vars'), 'utf8');
const keyLine = vars.split(/\r?\n/).find((l) => l.startsWith('SUI_SERVER_KEY='));
if (!keyLine) throw new Error('no SUI_SERVER_KEY in server/.dev.vars: run node chain/keys.mjs first');
const signer = Ed25519Keypair.fromSecretKey(decodeSuiPrivateKey(keyLine.slice('SUI_SERVER_KEY='.length).trim()).secretKey);
const me = signer.getPublicKey().toSuiAddress();
const client = new SuiGrpcClient({ baseUrl: NETS[network].url, network });
console.log(`[chain] ${network} as ${me}`);

if (NETS[network].faucet) {
  await requestSuiFromFaucetV2({ host: NETS[network].faucet, recipient: me });
  await new Promise((r) => setTimeout(r, 1500));
}
const bal = await client.core.getBalance({ owner: me });
console.log(`[chain] gas: ${(Number(bal.balance.balance) / 1e9).toFixed(3)} SUI`);
if (Number(bal.balance.balance) < 2e8) throw new Error('not enough SUI for gas: fund the server address first');

async function run(tx, label) {
  tx.setSender(me);
  const res = await client.core.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, objectTypes: true } });
  const t = res.Transaction ?? res.FailedTransaction ?? res;
  const ok = t.effects?.status?.success ?? t.status?.success;
  if (!ok) throw new Error(`${label} failed: ${JSON.stringify(t.effects?.status ?? t.status)}`);
  await client.core.waitForTransaction({ digest: t.digest });
  const created = (t.effects?.changedObjects ?? []).filter((o) => o.idOperation === 'Created' && o.outputState !== 'DoesNotExist').map((o) => ({ id: o.objectId, type: o.outputState === 'PackageWrite' ? 'package' : t.objectTypes?.[o.objectId] ?? '' }));
  console.log(`[chain] ${label}: ${t.digest} (${created.length} new objects)`);
  if (process.env.DEBUG_CHAIN) console.log(JSON.stringify((t.effects?.changedObjects ?? []).filter((o) => o.idOperation === 'Created').map((o) => ({ ...o, type: t.objectTypes?.[o.objectId] })), null, 1));
  return { digest: t.digest, created };
}

// 1) publish
const build = JSON.parse(execFileSync(SUI, ['move', 'build', '--dump-bytecode-as-base64', '--path', resolve(here, '../../move/flurry')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
const pub = new Transaction();
const [upgradeCap] = pub.publish({ modules: build.modules, dependencies: build.dependencies });
pub.transferObjects([upgradeCap], me);
const published = await run(pub, 'publish');
const find = (suffix) => published.created.find((o) => o.type.endsWith(suffix))?.id ?? null;
const pkg = published.created.find((o) => o.type === 'package')?.id ?? null;
const ids = {
  network,
  package: pkg,
  town: find('::town::Town'),
  shop: find('::cosmetic::Shop'),
  adminCap: find('::town::AdminCap'),
  gameCap: find('::town::GameCap'),
  upgradeCap: find('::package::UpgradeCap'),
  publisher: find('::package::Publisher'),
  server: me,
  publishedAt: new Date().toISOString(),
};
if (!ids.package || !ids.town || !ids.gameCap) throw new Error(`could not find the new objects: ${JSON.stringify(published.created)}`);

// 2) boards, display, shop
// one board per transaction, so each new Board id is unambiguous
ids.boards = {};
for (const [game, lower] of [['dash', false], ['race', true], ['sumo', false], ['snowball', false]]) {
  const b = new Transaction();
  b.moveCall({ target: `${ids.package}::board::open`, arguments: [b.object(ids.gameCap), b.pure.string(game), b.pure.bool(lower), b.pure.u64(20)] });
  ids.boards[game] = (await run(b, `board ${game}`)).created.find((o) => o.type.endsWith('::board::Board'))?.id ?? null;
}
const setup = new Transaction();
// the paid looks from the shared catalogue (free looks need no object; unlocks are found, never sold: lane F5)
const SHOP = CATALOG.filter((c) => c.price > 0 && !c.unlock).map((c) => [c.sku, c.kind, c.item, c.name, c.rarity, c.price]);
for (const [sku, kind, item, name, rarity, price] of SHOP) {
  setup.moveCall({
    target: `${ids.package}::cosmetic::stock`,
    arguments: [setup.object(ids.shop), setup.object(ids.gameCap), setup.pure.string(sku), setup.pure.string(kind), setup.pure.string(item), setup.pure.string(name), setup.pure.u8(rarity), setup.pure.string(''), setup.pure.u64(price), setup.pure.u64(0)],
  });
}
await run(setup, 'shop');
// the Lucky Igloo wheel: the same prize table the game shows, now readable by anyone on-chain
const wheel = new Transaction();
wheel.moveCall({
  target: `${ids.package}::lucky::open`,
  arguments: [wheel.object(ids.gameCap), wheel.pure.vector('u64', PRIZES.map((p) => p.flakes)), wheel.pure.vector('string', PRIZES.map((p) => p.sku)), wheel.pure.vector('u64', PRIZES.map((p) => p.weight))],
});
ids.wheel = (await run(wheel, 'lucky wheel')).created.find((o) => o.type.endsWith('::lucky::Wheel'))?.id ?? null;
ids.shopItems = SHOP.map(([sku, , , name, , price]) => ({ sku, name, price }));

// display (needs the system display registry, which newer networks have at 0xd)
try {
  const reg = await client.core.getObjects({ objectIds: ['0xd'] });
  if (reg.objects?.[0] && !(reg.objects[0] instanceof Error)) {
    const d = new Transaction();
    for (const mod of ['trophy', 'cosmetic']) {
      const cap = d.moveCall({ target: `${ids.package}::${mod}::setup_display`, arguments: [d.object('0xd'), d.object(ids.adminCap)] });
      d.transferObjects([cap], me);
    }
    await run(d, 'display');
    ids.display = true;
  } else {
    ids.display = false;
    console.log('[chain] no display registry on this network yet: skipped');
  }
} catch (e) {
  ids.display = false;
  console.log(`[chain] display skipped: ${e.message}`);
}

writeFileSync(resolve(here, `${network}.json`), `${JSON.stringify(ids, null, 2)}\n`);
console.log(`[chain] saved server/chain/${network}.json`);
// point the local server at this deployment (public ids only; the key line is left alone)
const env = {
  SUI_NETWORK: network,
  SUI_RPC: NETS[network].url,
  FLURRY_PACKAGE: ids.package,
  FLURRY_TOWN: ids.town,
  FLURRY_SHOP: ids.shop,
  FLURRY_GAMECAP: ids.gameCap,
  FLURRY_BOARD_DASH: ids.boards.dash,
  FLURRY_BOARD_RACE: ids.boards.race,
  FLURRY_BOARD_SUMO: ids.boards.sumo,
  FLURRY_BOARD_SNOWBALL: ids.boards.snowball,
  FLURRY_WHEEL: ids.wheel,
};
const devVars = resolve(here, '../.dev.vars');
const kept = readFileSync(devVars, 'utf8')
  .split(/\r?\n/)
  .filter((l) => l && !Object.keys(env).some((k) => l.startsWith(`${k}=`)));
writeFileSync(devVars, `${[...kept, ...Object.entries(env).map(([k, v]) => `${k}=${v}`)].join('\n')}\n`);
console.log('[chain] server/.dev.vars now points at this deployment');
console.log(JSON.stringify({ package: ids.package, town: ids.town, shop: ids.shop, boards: ids.boards }, null, 2));
