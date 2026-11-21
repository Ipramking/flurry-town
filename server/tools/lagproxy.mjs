// A latency proxy for testing how the game feels online: forwards HTTP and WebSockets to the game server and delays
// every message each way (order kept, optional jitter). Point the client at it with VITE_API.
// node tools/lagproxy.mjs --port 8790 --to http://127.0.0.1:8788 --ms 75 [--jitter 20]    (75 ms each way = 150 ms ping)
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
const PORT = Number(opt('port', 8790));
const TO = new URL(opt('to', 'http://127.0.0.1:8788'));
const MS = Number(opt('ms', 75));
const JITTER = Number(opt('jitter', 0));

// one per direction: each message waits MS (+ jitter) but never overtakes the one before it
const pacer = () => {
  let last = 0;
  return (fn) => {
    const at = Math.max(last, Date.now() + MS + Math.random() * JITTER);
    last = at;
    setTimeout(fn, at - Date.now());
  };
};

const server = http.createServer((req, res) => {
  const body = [];
  req.on('data', (c) => body.push(c));
  req.on('end', () => {
    const up = pacer();
    const down = pacer();
    up(() => {
      const fwd = http.request({ host: TO.hostname, port: TO.port, path: req.url, method: req.method, headers: { ...req.headers, host: TO.host } }, (r) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () =>
          down(() => {
            res.writeHead(r.statusCode ?? 502, r.headers);
            res.end(Buffer.concat(chunks));
          }),
        );
      });
      fwd.on('error', () => {
        res.writeHead(502);
        res.end();
      });
      fwd.end(Buffer.concat(body));
    });
  });
});

const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  wss.handleUpgrade(req, socket, head, (client) => {
    const toServer = pacer();
    const toClient = pacer();
    const waiting = [];
    const upstream = new WebSocket(`ws://${TO.host}${req.url}`, { headers: { origin: req.headers.origin ?? 'http://localhost:5173' } });
    upstream.on('open', () => {
      for (const [data, binary] of waiting) upstream.send(data, { binary });
      waiting.length = 0;
    });
    client.on('message', (data, binary) =>
      toServer(() => {
        if (upstream.readyState === WebSocket.OPEN) upstream.send(data, { binary });
        else if (upstream.readyState === WebSocket.CONNECTING) waiting.push([data, binary]);
      }),
    );
    upstream.on('message', (data, binary) => toClient(() => client.readyState === WebSocket.OPEN && client.send(data, { binary })));
    client.on('close', () => toServer(() => upstream.close()));
    upstream.on('close', () => toClient(() => client.close()));
    client.on('error', () => upstream.terminate());
    upstream.on('error', () => client.terminate());
  });
});

server.listen(PORT, '127.0.0.1', () => console.log(`[lag] :${PORT} -> ${TO.host}, ${MS} ms each way${JITTER ? ` (+0-${JITTER} jitter)` : ''}`));
