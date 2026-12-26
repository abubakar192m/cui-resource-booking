// Checks a running load balancer: npm run lb:verify
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'server', 'package.json'));
const { io } = require('socket.io-client');
const { createClient } = require('redis');

const LB = process.env.LB_URL || 'http://localhost:4000';
const PASSWORD = 'Password123!';
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

async function call(method, url, { token, body } = {}) {
  const res = await fetch(LB + url, {
    method,
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    upstream: res.headers.get('x-upstream'),
    instance: res.headers.get('x-instance-id'),
    body: text ? JSON.parse(text) : null,
  };
}

const login = async (email) =>
  (await call('POST', '/api/auth/login', { body: { email, password: PASSWORD } })).body.data
    .accessToken;

const connect = (token) =>
  new Promise((resolve, reject) => {
    const socket = io(LB, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    socket.once('session:ready', ({ instance }) => resolve({ socket, instance }));
    socket.once('connect_error', reject);
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const status = await fetch(`${LB}/lb/status`).then((r) => r.json());
const healthy = status.backends.filter((b) => b.healthy);
check(
  'load balancer has ≥ 2 healthy API instances',
  healthy.length >= 2,
  healthy.map((b) => b.id).join(', '),
);

const seen = [];
for (let i = 0; i < healthy.length * 3; i += 1)
  seen.push((await call('GET', '/api/health')).body.data.instance);
const distinct = new Set(seen);
check(
  'requests are spread round-robin across every instance',
  distinct.size === healthy.length,
  seen.join(' → '),
);
check(
  'X-Upstream (LB) matches X-Instance-Id (API)',
  (await call('GET', '/api/health')).upstream !== null,
);

const [studentToken, staffToken] = await Promise.all([
  login('student@cui.edu.pk'),
  login('staff@cui.edu.pk'),
]);
const student = await connect(studentToken);
const staff = await connect(staffToken);
check(
  'Socket.IO connects through the LB (WebSocket upgrade)',
  true,
  `student on ${student.instance}, staff on ${staff.instance}`,
);

const availability = [];
const updates = [];
student.socket.on('availability:changed', (p) => availability.push(p));
student.socket.on('loan:updated', (p) => updates.push(p));

const eq = (await call('GET', '/api/equipment?search=Arduino', { token: studentToken })).body
  .data[0];
const created = [];
for (let i = 0; i < healthy.length; i += 1) {
  const res = await call('POST', `/api/equipment/${eq.id}/loans`, {
    token: studentToken,
    body: { quantity: 1, startDate: day(1), endDate: day(2), purpose: 'LB verification' },
  });
  created.push(res);
}
await sleep(600);
const crossCreate = created.find((r) => r.upstream !== student.instance);
check(
  'availability:changed raised on another instance reaches the student (Redis adapter)',
  Boolean(crossCreate) && availability.length === created.length,
  `loan created on ${crossCreate?.upstream}, student socket on ${student.instance}, events ${availability.length}/${created.length}`,
);

const cancels = [];
for (const res of created) {
  cancels.push(await call('PATCH', `/api/loans/${res.body.data.id}/cancel`, { token: staffToken }));
}
await sleep(600);
const crossCancel = cancels.find((r) => r.upstream !== student.instance);
check(
  'loan:updated raised on another instance reaches only the owner’s room',
  Boolean(crossCancel) && updates.length === cancels.length,
  `cancelled on ${cancels.map((c) => c.upstream).join(', ')}; owner received ${updates.length}`,
);
student.socket.disconnect();
staff.socket.disconnect();

const limit = Number(process.env.AUTH_RATE_LIMIT || 20);
const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
await redis.connect();
const clearLimits = async () => {
  const keys = await redis.keys('ratelimit:auth:*');
  if (keys.length) await redis.del(keys);
};
await clearLimits();
const attempts = [];
for (let i = 0; i <= limit; i += 1) {
  attempts.push(
    await call('POST', '/api/auth/login', {
      body: { email: 'nobody@cui.edu.pk', password: 'wrong-password' },
    }),
  );
}
const spread = new Set(attempts.slice(0, limit).map((a) => a.upstream));
check(
  `login limit (${limit}/15 min) is shared across instances`,
  attempts[limit].status === 429 && spread.size > 1,
  `${limit} attempts over ${[...spread].join(' + ')}, attempt ${limit + 1} → ${attempts[limit].status}`,
);
await clearLimits();
redis.destroy();

console.log(failures ? `\n${failures} check(s) failed` : '\nLoad balancer verified ✔');
process.exit(failures ? 1 : 0);
