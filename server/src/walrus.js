// Walrus, decentralised blob storage on Sui: replays of board-making runs are stored here, and the on-chain board
// entry links the blob id. Players' ghosts are then read back from a Walrus aggregator.
// HTTP API (docs.wal.app):
//   store: PUT {publisher}/v1/blobs?epochs=N  ->  { newlyCreated: { blobObject: { blobId } } } | { alreadyCertified: { blobId } }
//   read:  GET {aggregator}/v1/blobs/{blobId}
// Off unless WALRUS_PUBLISHER is set. Testnet (Mysten Labs): publisher https://publisher.walrus-testnet.walrus.space,
// aggregator https://aggregator.walrus-testnet.walrus.space (public; 10 MiB max per blob; blobs are public).
const trim = (s) => {
  const t = String(s ?? '').trim();
  return t.endsWith('/') ? t.slice(0, -1) : t;
};

export class Walrus {
  constructor(env) {
    this.publisher = trim(env.WALRUS_PUBLISHER);
    this.aggregator = trim(env.WALRUS_AGGREGATOR);
    this.epochs = Math.max(1, Math.min(53, Number(env.WALRUS_EPOCHS ?? 5) || 5));
  }

  get on() {
    return !!this.publisher;
  }

  // store bytes or a string; returns the blob id
  async store(body) {
    const res = await fetch(`${this.publisher}/v1/blobs?epochs=${this.epochs}`, { method: 'PUT', body, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`walrus publisher: HTTP ${res.status}`);
    const j = await res.json();
    const id = j?.newlyCreated?.blobObject?.blobId ?? j?.alreadyCertified?.blobId;
    if (!id || typeof id !== 'string') throw new Error('walrus publisher: no blob id in the answer');
    return id;
  }

  // where anyone can read a blob
  url(blobId) {
    return this.aggregator && blobId ? `${this.aggregator}/v1/blobs/${encodeURIComponent(blobId)}` : null;
  }
}
