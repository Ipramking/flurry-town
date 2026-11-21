// A local stand-in for a Walrus publisher + aggregator (same HTTP API, blobs kept in memory), for testing replays
// without publishing anything. Point the server at it in server/.dev.vars:
//   WALRUS_PUBLISHER=http://127.0.0.1:8791   WALRUS_AGGREGATOR=http://127.0.0.1:8791
// node tools/walrus-mock.mjs [--port 8791]
import http from 'node:http';
import { createHash } from 'node:crypto';

const argv = process.argv.slice(2);
const PORT = Number(argv.includes('--port') ? argv[argv.indexOf('--port') + 1] : 8791);
const blobs = new Map();
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, OPTIONS', 'access-control-allow-headers': '*' };

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    if (req.method === 'PUT' && url.pathname === '/v1/blobs') {
      const body = [];
      req.on('data', (c) => body.push(c));
      req.on('end', () => {
        const bytes = Buffer.concat(body);
        const blobId = createHash('sha256').update(bytes).digest('base64url').slice(0, 43);
        const known = blobs.has(blobId);
        blobs.set(blobId, bytes);
        const epochs = Number(url.searchParams.get('epochs') ?? 1);
        console.log(`[walrus-mock] ${known ? 'already certified' : 'stored'} ${blobId} (${bytes.length} bytes, ${epochs} epochs)`);
        res.writeHead(200, { 'content-type': 'application/json', ...cors });
        res.end(
          JSON.stringify(
            known
              ? { alreadyCertified: { blobId, event: { txDigest: 'mock', eventSeq: '0' }, endEpoch: epochs } }
              : { newlyCreated: { blobObject: { id: `0x${blobId.length.toString(16)}`, blobId, registeredEpoch: 0, certifiedEpoch: 0, size: bytes.length, encodingType: 'RS2', storage: { startEpoch: 0, endEpoch: epochs }, deletable: true }, resourceOperation: {}, cost: 0 } },
          ),
        );
      });
      return;
    }
    const m = req.method === 'GET' && url.pathname.match(/^\/v1\/blobs\/([A-Za-z0-9_-]+)$/);
    if (m && blobs.has(m[1])) {
      res.writeHead(200, { 'content-type': 'application/octet-stream', ...cors });
      return res.end(blobs.get(m[1]));
    }
    res.writeHead(404, cors);
    res.end('not found');
  })
  .listen(PORT, '127.0.0.1', () => console.log(`[walrus-mock] publisher + aggregator on :${PORT}`));
