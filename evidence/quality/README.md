# Quality evidence

Every number below comes from the files in this folder, measured on 2026-12-27 against the local production build (`next start` on :3000, API on :4000, Docker MongoDB and Redis). Nothing here was run against a deployed site.

## Lighthouse 12 (mobile profile, simulated throttling)

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| `/` | 93 | 100 | 100 | 100 | 2.2 s | 270 ms | 0 |
| `/resources` | 89 | 100 | 100 | 100 | 1.9 s | 420 ms | 0 |

Reports: `lighthouse-home.report.html`, `lighthouse-resources.report.html` (and `.json`).

The first run scored 72 and 77 for performance and 94 for accessibility on `/resources`. Changes made:
- The disabled pagination label had a contrast ratio of 2.55, so the faded text became readable text with a dashed border.
- The resource cards skipped from `h1` to `h3`; they now use `h2`.
- `socket.io-client` is now loaded only when live updates are switched on.

Total blocking time changes from run to run on this machine.

## autocannon 8: the equipment list with and without the Redis cache

`GET /api/v1/resources?page=1&limit=12`, 20 connections, 20 s each, same machine and database (`autocannon.txt`).

| Instance | Avg req/s | Avg latency | p99 latency | Requests in 20 s |
|---|---|---|---|---|
| :4000 with Redis (`X-Cache: HIT`) | 1,191 | 16.3 ms | 40 ms | 24k |
| :4300 without Redis (`X-Cache: MISS`, reads MongoDB) | 210 | 94.7 ms | 219 ms | 4k |

The cached list served about 5.7 times the requests at about one sixth of the latency. The no-cache run is the same code started with `REDIS_URL` pointing at a port where nothing listens, which is also the API's fallback when Redis goes down.

## OWASP ZAP baseline (passive scan, local only)

`zap-baseline.py -t http://host.docker.internal:3000` (`zap-baseline-before.txt`, `zap-baseline-after.txt`, `zap-baseline.html`).

| Run | FAIL | WARN | PASS |
|---|---|---|---|
| Before | 0 | 11 | 57 |
| After adding security headers in `web/next.config.ts` | 0 | 8 | 60 |

Fixed by the new headers:
- No CSP.
- No anti-clickjacking header (now `frame-ancestors 'none'` and `X-Frame-Options: DENY`).
- No `X-Content-Type-Options`.
- No `Permissions-Policy`.
- A broad `img-src` in the first CSP draft.

Remaining warnings, all accepted:
- **CSP `script-src 'unsafe-inline'`.** Next.js hydration uses inline scripts. A nonce-based CSP would make every page dynamic and remove SSG and ISR, which the exam requires.
- **Content-Type missing on 307 redirects** (middleware redirects to `/login`). These have no body.
- **User-controllable attribute on `/login?callbackUrl=`.** The value goes through `safe-redirect.ts` (same-site paths only) and React escapes it.
- **Big redirect.** The redirect body holds the target URL only.
- **Informational items.** Non-storable content (dynamic pages are not cached on purpose), session management response (the Auth.js cookie), "modern web application", and COEP missing (no cross-origin isolation is needed).
