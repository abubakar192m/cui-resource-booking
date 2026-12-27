# Rendering decisions (web/)

The web app is Next.js 15 (App Router). Server Components are the default; `'use client'` is only on the parts that need state, effects or browser APIs (forms, the loan list, the account menu, error boundaries), never on a whole page or layout.

| Page | Strategy | Why this strategy here |
|---|---|---|
| `/` | **SSG** (`○`) | The landing text and links are the same for everyone and never depend on data, so it is built once and served from the CDN. |
| `/resources` | **SSR, dynamic** (`ƒ`), API call with `cache: 'no-store'` | Free-unit counts change every time a student borrows or staff mark a return, and the page depends on `?q=` and `?page=`. A cached list would show units that are already gone. Results stream inside `<Suspense>` (no `loading.tsx`, see below). |
| `/resources/[id]` | **ISR** (`●`), `revalidate = 60`, `generateStaticParams` | Detail pages are read far more than they change. They are prebuilt for every item and refreshed at most every 60 s, and at once by tag after a booking changes that item. Up to 60 s of staleness is safe: the count is only a hint, and the API checks live stock in one atomic update on every loan request, answering **409 "Not enough units left"** if the units are gone. Unknown ids are rendered on first request; `notFound()` is called only when the API answers 404, so a sleeping API is never cached as "not found". |
| `/dashboard` | **Dynamic server page** (`ƒ`) with a Client Component inside | The content belongs to the signed-in student. The server page only frames it; the loan list and request form are a Client Component, because they use TanStack Query (loading, error, optimistic updates). |
| `/login` | **Static** (`○`) with a Client Component form | The page itself is the same for everyone. Only the form needs state (pending, error message, `callbackUrl`). |
| `/staff` | **SSR** (`ƒ`), staff only | Staff act on the current state of every loan, so it is rendered per request. The role is checked again on the server, not only in middleware. |
| `/staff/equipment` | **SSR** (`ƒ`), staff only | Staff edit the live catalogue, so it is rendered per request; the role is checked again on the server. The add, edit and remove forms are one Client Component that calls `/api/staff/equipment` and then `router.refresh()`. |
| `/staff/insights` | **SSR** (`ƒ`), staff only, `cache: 'no-store'` | Live counts (overdue loans, units in use, waitlist demand) from MongoDB aggregation pipelines; a cached copy would hide a loan that just became overdue. Charts are plain HTML bars drawn on the server, so the page ships almost no JavaScript (1.06 kB); only the Remind button is a Client Component. |
| `/forbidden` | **SSG** (`○`) | A fixed explanation for the wrong role. |
| unknown URL | `not-found.tsx` (`○ /_not-found`), plus `resources/[id]/not-found.tsx` | Custom 404 with the site layout and footer. |
| `/api/*` Route Handlers | **Dynamic** (`ƒ`) | They read the session cookie and forward to the API with the token, so they run per request on the server. The browser never sees the API token or URL. |
| first-render server failure | `pages/500.tsx` (`○ /500`) | When an ISR page fails while first generated (API down), Next.js serves its static 500 page. This one keeps the header, footer and a retry button, and nothing is cached, so the next request tries again. |

## Rules followed

- The root layout never calls `auth()`, `cookies()` or `headers()`; doing so would turn every page dynamic and silently remove SSG and ISR. Login state in the navigation bar is a small Client Component.
- No `loading.tsx` in `app/` or `app/resources/`: it would also wrap `[id]`, and an unknown id would then show the 404 page with HTTP status 200. The list uses `<Suspense>` instead.
- The ISR page does not read `headers()`; it makes its own correlation id for its API call.
- `generateStaticParams` returns `[]` when the API cannot be reached, so a sleeping API cannot fail the Vercel build.
- `params` and `searchParams` are awaited (they are Promises in Next 15).
- Search and page live in the URL. A new search sends only `q`, so it starts at page 1. Bad values (`page=abc`, `page=-1`, `page=1`, an empty or padded `q`) redirect to the clean URL.
- Dates are formatted in `Asia/Karachi` on server and client alike.

## Checked against `next start`

- `curl -o /dev/null -w "%{http_code}"` on an unknown resource id prints **404**; a malformed id and an unknown URL also give 404.
- With the API stopped, a not-yet-built detail page answers **500** with the custom page (footer and retry), and once the API is back the same id answers 404, so the failure was not cached. Prebuilt detail pages keep serving their last version.

## `next build` route table

Final build (Next.js 15.5.31, after Phase 8). The `ƒ /api/*` rows are the Route Handlers the browser calls; they forward to the Express API with the token from the session.

```text
Route (app)                                   Size  First Load JS  Revalidate  Expire
┌ ○ /                                        171 B         106 kB
├ ○ /_not-found                              156 B         103 kB
├ ƒ /api/auth/[...nextauth]                  156 B         103 kB
├ ƒ /api/bookings                            156 B         103 kB
├ ƒ /api/bookings/[id]/calendar              156 B         103 kB
├ ƒ /api/bookings/[id]/cancel                156 B         103 kB
├ ƒ /api/health                              156 B         103 kB
├ ƒ /api/socket-ticket                       156 B         103 kB
├ ƒ /api/staff/bookings                      156 B         103 kB
├ ƒ /api/staff/bookings/[id]/remind          156 B         103 kB
├ ƒ /api/staff/bookings/[id]/status          156 B         103 kB
├ ƒ /api/staff/equipment                     156 B         103 kB
├ ƒ /api/staff/equipment/[id]                156 B         103 kB
├ ƒ /api/waitlist                            156 B         103 kB
├ ƒ /api/waitlist/[resourceId]               156 B         103 kB
├ ƒ /dashboard                             9.46 kB         125 kB
├ ○ /forbidden                               171 B         106 kB
├ ○ /login                                 1.18 kB         107 kB
├ ƒ /resources                             2.59 kB         112 kB
├ ● /resources/[id]                        2.59 kB         112 kB          1m      1y
├   ├ /resources/6b30cf7ee7ca03892311077c                                  1m      1y
├   ├ /resources/6b30cf7ee7ca03892311078c                                  1m      1y
├   ├ /resources/6b30cf7ee7ca038923110777                                  1m      1y
├   └ [+24 more paths]
├ ƒ /staff                                 1.34 kB         108 kB
├ ƒ /staff/equipment                       2.65 kB         109 kB
└ ƒ /staff/insights                        1.06 kB         107 kB
+ First Load JS shared by all               103 kB
  ├ chunks/255-7494a9ede854e6b1.js         46.6 kB
  ├ chunks/4bd1b696-c023c6e3521b1417.js    54.2 kB
  └ other shared chunks (total)            2.03 kB

Route (pages)                                 Size  First Load JS
┌   /_app                                      0 B        95.2 kB
└ ○ /500 (2542 ms)                         7.47 kB         103 kB
+ First Load JS shared by all               100 kB
  ├ chunks/framework-acd67e14855de5a2.js   57.7 kB
  ├ chunks/main-af4fe7f03faaf14a.js        35.4 kB
  └ other shared chunks (total)            6.93 kB

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```
