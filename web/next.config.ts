import path from 'node:path';
import type { NextConfig } from 'next';

// Live updates connect to the API's Socket.IO, so its origin (as ws:/wss:) is allowed too.
const socketOrigin = (() => {
  const url = process.env.NEXT_PUBLIC_SOCKET_URL;
  if (!url) return '';
  try {
    const { protocol, host } = new URL(url);
    return `${protocol === 'https:' ? 'wss' : 'ws'}://${host} ${protocol}//${host}`;
  } catch {
    return '';
  }
})();

const isDev = process.env.NODE_ENV === 'development';

// Next.js hydration uses inline scripts, so 'unsafe-inline' stays for scripts; everything is
// still limited to this site (plus the socket origin), and the page cannot be framed.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", // no external images are shown
  "font-src 'self' data:",
  `connect-src 'self' ${socketOrigin}${isDev ? ' ws:' : ''}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The repo has more than one lockfile; trace files from this app's folder only.
  outputFileTracingRoot: path.join(__dirname),
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
