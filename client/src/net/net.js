// WebSocket link to the town room (server: Cloudflare Worker + Durable Object).
export const API = import.meta.env.VITE_API ?? 'http://127.0.0.1:8787';
export const WS = API.replace(/^http/, 'ws');

export class Net {
  constructor() {
    this.handlers = {};
    this.ws = null;
    this.id = null;
    this.ready = false;
  }

  on(t, fn) {
    this.handlers[t] = fn;
  }

  // resolves with the welcome message, or null if the server can't be reached (the town still works offline)
  connect(url, hello, timeoutMs = 5000) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => {
        if (!done) {
          done = true;
          resolve(v);
        }
      };
      let ws;
      try {
        ws = new WebSocket(url);
      } catch {
        finish(null);
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => finish(null), timeoutMs);
      ws.onopen = () => ws.send(JSON.stringify(hello));
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.t === 'welcome') {
          clearTimeout(timer);
          this.id = m.id;
          this.ready = true;
          finish(m);
        }
        this.handlers[m.t]?.(m);
      };
      ws.onclose = () => {
        clearTimeout(timer);
        const was = this.ready;
        this.ready = false;
        finish(null);
        if (was) this.handlers.close?.();
      };
      ws.onerror = () => {};
    });
  }

  send(m) {
    if (this.ready && this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
}

export async function fetchJSON(path, init) {
  const res = await fetch(`${API}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

// POST JSON, with the signed-in session token when there is one (guests send none)
export function postJSON(path, body, token) {
  return fetchJSON(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}
