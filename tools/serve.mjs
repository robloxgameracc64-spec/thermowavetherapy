// Static server for the mirrored site, with a passthrough proxy for the
// content API (/api/*): the front-end is local, catalogs and games come from
// upstream. Proxying server-side sidesteps CORS entirely.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { connect as tlsConnect } from 'node:tls';
import { connect as netConnect } from 'node:net';

const ROOT = path.resolve(process.argv[2] ?? '.');
const PORT = Number(process.argv[3] ?? 5178);
const UPSTREAM = (process.env.UPSTREAM ?? 'https://thermowavetherapy.com').replace(/\/$/, '');
const PROXY_PREFIXES = ['/api/', '/cdn-cgi/'];
// The app derives the Wisp URL from location.host, so locally it points at this
// server; the real Wisp server lives at the upstream origin and must be tunnelled.
const WISP_PATHS = ['/ws/', '/wisp/', '/socket/'];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
};

const HOP = new Set(['host', 'connection', 'content-length', 'accept-encoding', 'transfer-encoding']);

async function proxy(req, res, url) {
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k.toLowerCase())) headers[k] = v;

  const chunks = [];
  for await (const c of req) chunks.push(c);

  try {
    const up = await fetch(UPSTREAM + url.pathname + url.search, {
      method: req.method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
      redirect: 'follow',
    });
    const out = {};
    for (const [k, v] of up.headers) if (!HOP.has(k.toLowerCase()) && k.toLowerCase() !== 'content-encoding') out[k] = v;
    res.writeHead(up.status, out);
    res.end(Buffer.from(await up.arrayBuffer()));
  } catch (e) {
    console.error(`proxy ${url.pathname}: ${e.message}`);
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' }).end('upstream error');
  }
}

const server = createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch { res.writeHead(400).end('bad request'); return; }

  let p = decodeURIComponent(url.pathname);
  if (PROXY_PREFIXES.some(px => p.startsWith(px))) return proxy(req, res, url);
  if (p.endsWith('/')) p += 'index.html';

  const target = path.join(ROOT, path.normalize(p).replace(/^[/\\]+/, ''));
  if (!target.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }

  const s = await stat(target).catch(() => null);
  const file = s?.isFile() ? target : path.join(ROOT, 'index.html');
  if (!s?.isFile() && p !== 'index.html') console.log(`  [fallback->html] ${p}`);

  try {
    const buf = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(buf);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
  }
});

// Wisp runs over WebSocket. Tunnel the upgrade through to the upstream origin and
// then pipe raw bytes both ways: handshake and framing stay the app's business,
// so this stays a byte-transparent pipe rather than a WebSocket implementation.
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  const key = req.headers['sec-websocket-key'];
  if (!key || !WISP_PATHS.some(px => url.pathname.startsWith(px))) {
    socket.destroy();
    return;
  }

  const up = new URL(UPSTREAM);
  const secure = up.protocol === 'https:';
  const conn = (secure ? tlsConnect : netConnect)({
    host: up.hostname,
    port: Number(up.port) || (secure ? 443 : 80),
    servername: up.hostname,
  }, () => {
    const lines = [
      `GET ${url.pathname}${url.search} HTTP/1.1`,
      `Host: ${up.host}`,
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Version: ${req.headers['sec-websocket-version'] ?? '13'}`,
      `Sec-WebSocket-Key: ${key}`,
      `Origin: ${up.origin}`,
    ];
    if (req.headers['sec-websocket-protocol']) lines.push(`Sec-WebSocket-Protocol: ${req.headers['sec-websocket-protocol']}`);
    if (req.headers.cookie) lines.push(`Cookie: ${req.headers.cookie}`);
    conn.write(lines.join('\r\n') + '\r\n\r\n');
    if (head?.length) conn.write(head);
    conn.pipe(socket);
    socket.pipe(conn);
  });

  const kill = () => { socket.destroy(); conn.destroy(); };
  conn.on('error', kill);
  socket.on('error', kill);
});

server.listen(PORT, () => console.log(`serving ${ROOT} at http://localhost:${PORT}  (api + wisp -> ${UPSTREAM})`));
