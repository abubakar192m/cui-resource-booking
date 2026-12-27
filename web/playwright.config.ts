import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against a production build of the web app and the real Express API,
// with their own seeded database (and Redis logical DB), on their own ports, so they never
// touch development data.
//   E2E_MONGODB_URI  default mongodb://localhost:27017/cui_booking_e2e
//   E2E_REDIS_URL    default redis://localhost:6379/2
const API_PORT = 4100;
const WEB_PORT = 3100;
const API_URL = `http://localhost:${API_PORT}`;
const WEB_URL = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: WEB_URL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Started in this order: the API is seeded and healthy before the web app is built.
  webServer: [
    {
      command: 'node src/seed.js && node src/server.js',
      cwd: '../server',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      env: {
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        MONGODB_URI: process.env.E2E_MONGODB_URI ?? 'mongodb://localhost:27017/cui_booking_e2e',
        REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379/2',
        CLIENT_URL: WEB_URL,
        AUTH_RATE_LIMIT: '1000',
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `npm run build && npx next start -p ${WEB_PORT}`,
      url: `${WEB_URL}/`,
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: 'ignore',
      env: {
        API_BASE_URL: API_URL,
        // Read at build time: the browser connects to the API's Socket.IO with a ticket.
        NEXT_PUBLIC_SOCKET_URL: API_URL,
        // A fresh secret for every run: the cookies only live as long as the test servers.
        AUTH_SECRET: randomBytes(32).toString('base64'),
        AUTH_TRUST_HOST: 'true',
        LOG_LEVEL: 'warn',
      },
    },
  ],
});
