// On-chain writer. The Ledger queues what the referee has verified (Flakes earned, how NPCs feel about players,
// new records), and this sends it to Sui in one batched transaction, signed by the server's GameCap key, which also
// pays the gas. Players never sign or pay for this. Config (public ids) comes from env; the key is a secret.
//   SUI_NETWORK, SUI_RPC, FLURRY_PACKAGE, FLURRY_TOWN, FLURRY_SHOP, FLURRY_GAMECAP, FLURRY_BOARD_{DASH,RACE,SUMO}
//   SUI_SERVER_KEY (secret: server/.dev.vars locally, `wrangler secret put` in production)
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { decodeSuiPrivateKey } from '@mysten/sui/cryptography';
import { Transaction } from '@mysten/sui/transactions';

const MAX_OPS = 90; // commands per transaction (well under the limit, keeps gas predictable)

export function chainConfig(env) {
  if (!env.SUI_SERVER_KEY || !env.FLURRY_PACKAGE || !env.FLURRY_TOWN || !env.FLURRY_GAMECAP) return null;
  return {
    network: env.SUI_NETWORK ?? 'testnet',
    url: env.SUI_RPC ?? 'https://fullnode.testnet.sui.io:443',
    pkg: env.FLURRY_PACKAGE,
    town: env.FLURRY_TOWN,
    shop: env.FLURRY_SHOP ?? null,
    gameCap: env.FLURRY_GAMECAP,
    boards: { dash: env.FLURRY_BOARD_DASH ?? null, race: env.FLURRY_BOARD_RACE ?? null, sumo: env.FLURRY_BOARD_SUMO ?? null },
  };
}

// merge a batch: credits add up per player, NPC standing adds up per (npc, player), posts keep each player's best
export function mergeOps(ops) {
  const credits = new Map();
  const debits = new Map();
  const records = new Map();
  const posts = new Map();
  const grants = [];
  for (const op of ops) {
    if (op.kind === 'credit') {
      const c = credits.get(op.addr) ?? { kind: 'credit', addr: op.addr, name: op.name, amount: 0, runs: 0 };
      c.amount += op.amount ?? 0;
      c.runs += op.runs ?? 0;
      c.name = op.name ?? c.name;
      credits.set(op.addr, c);
    } else if (op.kind === 'debit') {
      debits.set(op.addr, { kind: 'debit', addr: op.addr, amount: (debits.get(op.addr)?.amount ?? 0) + (op.amount ?? 0) });
    } else if (op.kind === 'grant') {
      grants.push(op);
    } else if (op.kind === 'record') {
      const k = `${op.npc}|${op.addr}`;
      const r = records.get(k) ?? { kind: 'record', npc: op.npc, addr: op.addr, helped: 0, hurt: 0, gifts: 0, missions: 0 };
      for (const f of ['helped', 'hurt', 'gifts', 'missions']) r[f] += op[f] ?? 0;
      records.set(k, r);
    } else if (op.kind === 'post') {
      const k = `${op.game}|${op.addr}`;
      const prev = posts.get(k);
      const better = !prev || (op.lower ? op.score < prev.score : op.score > prev.score);
      if (better) posts.set(k, op);
    }
  }
  // credits land before debits, so a player is never debited against Flakes still in flight
  return [...credits.values(), ...debits.values(), ...records.values(), ...posts.values(), ...grants];
}

export class ChainWriter {
  constructor(env) {
    this.cfg = chainConfig(env);
    if (!this.cfg) return;
    this.signer = Ed25519Keypair.fromSecretKey(decodeSuiPrivateKey(env.SUI_SERVER_KEY).secretKey);
    this.address = this.signer.getPublicKey().toSuiAddress();
    this.client = new SuiGrpcClient({ baseUrl: this.cfg.url, network: this.cfg.network });
  }

  get on() {
    return !!this.cfg;
  }

  // send one batch; returns { digest } or throws
  async send(ops) {
    const { pkg, town, gameCap, boards } = this.cfg;
    const tx = new Transaction();
    tx.setSender(this.address);
    const T = tx.object(town);
    const CAP = tx.object(gameCap);
    let n = 0;
    for (const op of ops) {
      if (n >= MAX_OPS) break;
      if (op.kind === 'credit' && op.amount > 0) {
        tx.moveCall({ target: `${pkg}::town::credit`, arguments: [T, CAP, tx.pure.address(op.addr), tx.pure.string(String(op.name ?? '').slice(0, 24)), tx.pure.u64(op.amount), tx.pure.u64(op.runs ?? 0)] });
      } else if (op.kind === 'debit' && op.amount > 0) {
        tx.moveCall({ target: `${pkg}::town::debit`, arguments: [T, CAP, tx.pure.address(op.addr), tx.pure.u64(op.amount)] });
      } else if (op.kind === 'grant' && this.cfg.shop) {
        tx.moveCall({ target: `${pkg}::cosmetic::grant`, arguments: [tx.object(this.cfg.shop), CAP, tx.pure.string(op.sku), tx.pure.address(op.addr)] });
      } else if (op.kind === 'record') {
        tx.moveCall({ target: `${pkg}::town::record`, arguments: [T, CAP, tx.pure.string(op.npc.slice(0, 24)), tx.pure.address(op.addr), tx.pure.u64(op.helped), tx.pure.u64(op.hurt), tx.pure.u64(op.gifts), tx.pure.u64(op.missions)] });
      } else if (op.kind === 'post' && boards[op.game]) {
        tx.moveCall({ target: `${pkg}::board::post`, arguments: [tx.object(boards[op.game]), CAP, tx.pure.address(op.addr), tx.pure.string(String(op.name ?? '').slice(0, 24)), tx.pure.u64(Math.max(0, Math.round(op.score))), tx.pure.string(String(op.replay ?? '').slice(0, 96))] });
      } else continue;
      n++;
    }
    if (!n) return { digest: null, sent: 0 };
    const res = await this.client.core.signAndExecuteTransaction({ transaction: tx, signer: this.signer, include: { effects: true } });
    const t = res.Transaction ?? res.FailedTransaction ?? res;
    if (!t.effects?.status?.success) throw new Error(`chain tx failed: ${JSON.stringify(t.effects?.status ?? 'no effects').slice(0, 300)}`);
    return { digest: t.digest, sent: n };
  }
}
