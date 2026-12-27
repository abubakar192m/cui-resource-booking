// Prometheus metrics (prom-client). Scraped from GET /metrics.
import client from 'prom-client';
import { env } from './config/env.js';

export const registry = new client.Registry();
registry.setDefaultLabels({ service: 'api', instance_id: env.instanceId });
client.collectDefaultMetrics({ register: registry });

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'HTTP requests by method, route pattern and status code',
  labelNames: ['method', 'route', 'status'],
  registers: [registry],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration by method and route pattern',
  labelNames: ['method', 'route'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [registry],
});

export const loanRequests = new client.Counter({
  name: 'loan_requests_total',
  help: 'Loan requests by outcome (created, not_enough_units)',
  labelNames: ['outcome'],
  registers: [registry],
});

// The route pattern (e.g. /api/v1/resources/:id), never the raw URL, so ids do not create a
// new time series each. Requests that matched no route share one label.
// req.baseUrl cannot be used: Express resets it when an error leaves the router (a 409 would
// be counted as "/bookings"). The mount prefix is the URL minus as many trailing segments as
// the route pattern has; every mount path in this app is static, so the prefix has no ids.
// A route may list aliases (['/me', '/my']): the alias that matches the URL's tail is used.
const partsOf = (pattern) => (pattern === '/' ? [] : pattern.split('/').slice(1));
const tailMatches = (parts, segments) =>
  parts.every((part, i) => part.startsWith(':') || part === segments[segments.length - parts.length + i]);

export function routeOf(req) {
  // Mounted handlers such as /graphql have no req.route; their mount path is the label.
  if (!req.route) return req.baseUrl || 'unmatched';
  const segments = req.originalUrl.split('?')[0].replace(/\/+$/, '').split('/');
  const patterns = [req.route.path].flat().map(String);
  const pattern = patterns.find((p) => tailMatches(partsOf(p), segments)) ?? patterns[0];
  const parts = partsOf(pattern);
  const suffix = parts.length ? `/${parts.join('/')}` : '';
  return `${segments.slice(0, segments.length - parts.length).join('/')}${suffix}` || '/';
}

export function metricsMiddleware(req, res, next) {
  if (req.path === '/metrics') return next();
  const stop = process.hrtime.bigint();
  res.on('finish', () => {
    const route = routeOf(req);
    const seconds = Number(process.hrtime.bigint() - stop) / 1e9;
    httpRequests.inc({ method: req.method, route, status: String(res.statusCode) });
    httpDuration.observe({ method: req.method, route }, seconds);
  });
  next();
}

// Open by default (local Prometheus). With METRICS_TOKEN set, a Bearer token is required.
export async function metricsHandler(req, res) {
  const token = process.env.METRICS_TOKEN;
  if (token && req.headers.authorization !== `Bearer ${token}`) {
    return res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Metrics token required' });
  }
  res.set('Content-Type', registry.contentType);
  res.send(await registry.metrics());
}
