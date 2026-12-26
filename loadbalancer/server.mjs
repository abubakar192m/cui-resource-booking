// Round-robin load balancer that also starts the API instances: npm run lb
import { fork } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argIndex = process.argv.indexOf('--instances');
const LB_PORT = Number(process.env.LB_PORT || 4000);
const BASE_PORT = Number(process.env.API_BASE_PORT || 4001);
const INSTANCES = Number(
  argIndex > -1 ? process.argv[argIndex + 1] : process.env.LB_INSTANCES || 2,
);
const HEALTH_INTERVAL_MS = 3000;
const STICKY_COOKIE = 'lb_node';

const log = (...args) => console.log(`[lb ${new Date().toISOString().slice(11, 19)}]`, ...args);

const external = process.env.LB_TARGETS?.split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const backends = (
  external ?? Array.from({ length: INSTANCES }, (_, i) => `http://127.0.0.1:${BASE_PORT + i}`)
).map((target, i) => ({
  id: `api-${i + 1}`,
  target,
  healthy: false,
  requests: 0,
  failures: 0,
  child: null,
}));

let shuttingDown = false;

function spawnInstance(backend, attempt = 0) {
  const port = new URL(backend.target).port;
  backend.child = fork(path.join(root, 'server/src/server.js'), [], {
    cwd: path.join(root, 'server'),
    env: { ...process.env, PORT: port, INSTANCE_ID: backend.id },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  const prefix = (line) => line && console.log(`[${backend.id}] ${line}`);
  for (const stream of [backend.child.stdout, backend.child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => chunk.split(/\r?\n/).forEach(prefix));
  }
  backend.child.on('exit', (code) => {
    backend.healthy = false;
    if (shuttingDown) return;
    const delay = Math.min(1000 * 2 ** attempt, 15_000);
    log(`${backend.id} exited (code ${code}); restarting in ${delay} ms`);
    setTimeout(() => spawnInstance(backend, attempt + 1), delay);
  });
}

function probe(backend) {
  return new Promise((resolve) => {
    const req = http.get(`${backend.target}/api/health`, { timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

async function checkAll() {
  await Promise.all(
    backends.map(async (b) => {
      const healthy = await probe(b);
      if (healthy !== b.healthy) log(`${b.id} is now ${healthy ? 'UP' : 'DOWN'} (${b.target})`);
      b.healthy = healthy;
    }),
  );
}

let cursor = 0;

function roundRobin(exclude) {
  for (let i = 0; i < backends.length; i += 1) {
    const b = backends[(cursor + i) % backends.length];
    if (b.healthy && b !== exclude) {
      cursor = (cursor + i + 1) % backends.length;
      return b;
    }
  }
  return null;
}

const readCookie = (req, name) =>
  req.headers.cookie
    ?.split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === name)?.[1];

function choose(req, exclude) {
  if (req.url.startsWith('/socket.io')) {
    const pinned = backends.find((b) => b.id === readCookie(req, STICKY_COOKIE));
    if (pinned?.healthy && pinned !== exclude) return pinned;
  }
  return roundRobin(exclude);
}

const PROXY_TIMEOUT_MS = 30_000;

function upstreamOptions(req, target) {
  const url = new URL(target);
  const prior = req.headers['x-forwarded-for'];
  const client = req.socket.remoteAddress;
  return {
    host: url.hostname,
    port: url.port,
    method: req.method,
    path: req.url,
    headers: {
      ...req.headers,
      'x-forwarded-for': prior ? `${prior}, ${client}` : client,
      'x-forwarded-host': req.headers.host ?? '',
      'x-forwarded-proto': 'http',
    },
  };
}

function decorateResponse(headers, req) {
  const backend = req.lbBackend;
  headers['x-upstream'] = backend.id;
  if (req.url.startsWith('/socket.io') && readCookie(req, STICKY_COOKIE) !== backend.id) {
    const sticky = `${STICKY_COOKIE}=${backend.id}; Path=/socket.io; HttpOnly; SameSite=Lax`;
    headers['set-cookie'] = [...[].concat(headers['set-cookie'] ?? []), sticky];
  }
  return headers;
}

// Plain HTTP: stream the request to the backend and its response back to the client.
function proxyWeb(req, res, target, onError) {
  const upstream = http.request(upstreamOptions(req, target), (upRes) => {
    res.writeHead(upRes.statusCode, decorateResponse({ ...upRes.headers }, req));
    upRes.pipe(res);
  });
  upstream.setTimeout(PROXY_TIMEOUT_MS, () =>
    upstream.destroy(Object.assign(new Error('upstream timeout'), { code: 'ETIMEDOUT' })),
  );
  upstream.on('error', onError);
  // A retried GET has already been read, so there is nothing left to pipe.
  if (req.readableEnded) upstream.end();
  else req.pipe(upstream);
}

// WebSocket: replay the upgrade request, then join the two sockets.
function proxyUpgrade(req, socket, head, target) {
  const upstream = http.request(upstreamOptions(req, target));
  const fail = () => socket.destroy();
  upstream.on('error', fail);
  upstream.on('response', (upRes) => {
    socket.end(`HTTP/1.1 ${upRes.statusCode} ${upRes.statusMessage}\r\n\r\n`);
  });
  upstream.on('upgrade', (upRes, upSocket, upHead) => {
    const lines = [`HTTP/1.1 101 Switching Protocols`];
    for (let i = 0; i < upRes.rawHeaders.length; i += 2) {
      lines.push(`${upRes.rawHeaders[i]}: ${upRes.rawHeaders[i + 1]}`);
    }
    socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (upHead?.length) socket.write(upHead);
    if (head?.length) upSocket.write(head);
    upSocket.on('error', fail);
    socket.on('error', () => upSocket.destroy());
    upSocket.pipe(socket).pipe(upSocket);
  });
  upstream.end();
}

const sendJson = (res, status, body) => {
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

function forward(req, res, exclude) {
  const backend = choose(req, exclude);
  if (!backend) {
    return sendJson(res, 503, {
      success: false,
      code: 'NO_HEALTHY_UPSTREAM',
      message: 'No API instance is available right now',
    });
  }
  req.lbBackend = backend;
  backend.requests += 1;
  proxyWeb(req, res, backend.target, (err) => {
    backend.failures += 1;
    if (['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH'].includes(err.code)) backend.healthy = false;
    // Bodies of POST/PUT/PATCH are already consumed, so only idempotent reads are retried.
    const retryable = (req.method === 'GET' || req.method === 'HEAD') && !req.lbRetried;
    if (retryable && !res.headersSent) {
      req.lbRetried = true;
      log(`${backend.id} failed (${err.code}); retrying ${req.method} ${req.url}`);
      return forward(req, res, backend);
    }
    sendJson(res, 502, {
      success: false,
      code: 'BAD_GATEWAY',
      message: 'Upstream API instance failed',
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.url === '/lb/status') {
    return sendJson(res, 200, {
      strategy: 'round-robin + sticky cookie for Socket.IO polling',
      backends: backends.map(({ id, target, healthy, requests, failures }) => ({
        id,
        target,
        healthy,
        requests,
        failures,
      })),
    });
  }
  forward(req, res);
});

server.on('upgrade', (req, socket, head) => {
  const backend = choose(req);
  if (!backend) return socket.destroy();
  req.lbBackend = backend;
  backend.requests += 1;
  proxyUpgrade(req, socket, head, backend.target);
});

if (!external) backends.forEach((b) => spawnInstance(b));
setInterval(checkAll, HEALTH_INTERVAL_MS).unref();
checkAll();

server.listen(LB_PORT, () => {
  log(
    `load balancer on http://localhost:${LB_PORT} → ${backends.map((b) => `${b.id}@${b.target}`).join(', ')}`,
  );
  log(`status: http://localhost:${LB_PORT}/lb/status`);
});

const shutdown = () => {
  shuttingDown = true;
  backends.forEach((b) => b.child?.kill());
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
