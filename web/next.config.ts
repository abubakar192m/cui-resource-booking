import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The repo has more than one lockfile; trace files from this app's folder only.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
