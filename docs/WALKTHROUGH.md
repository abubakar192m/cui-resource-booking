# Walkthrough: the code, question by question

A guide to the final-term code. For each exam question it covers the files to open, what happens step by step, why it was built that way, and three questions an examiner might ask, with answers that point to the code.

Big picture first:

- **Two programs.** `server/` is the Express API from the midterm, extended with the exam contract `/api/v1`. `web/` is the Next.js app.
- **The browser talks only to Next.js.** Next.js talks to the API from the server, with the user's API token taken out of the encrypted session cookie, so the token never reaches browser JavaScript.

---

## Q1: Next.js routes and rendering

**Files:** `web/src/app/layout.tsx`, `page.tsx`, `resources/page.tsx`, `resources/[id]/page.tsx`, `dashboard/page.tsx`, `staff/page.tsx`, `not-found.tsx`, `components/site-header.tsx`, `components/site-footer.tsx`, `DECISIONS.md`.

**What happens:**

1. `layout.tsx` wraps every page in the providers, the header (navigation bar) and the footer. The footer shows the name and registration number from `lib/site.ts`. The layout calls neither `auth()` nor `headers()`, because either call would make every page dynamic and switch off SSG and ISR. The signed-in name in the header comes from a small Client Component (`account-menu.tsx`) instead.
2. `/` has no data, so Next builds it once at build time: **SSG** (`○` in the build table).
3. `/resources` reads `searchParams` (`q`, `page`) and calls `listResources` with `cache: 'no-store'`, so it is **SSR** on every request (`ƒ`).
   - Bad values such as `page=abc` redirect to the clean URL (`lib/search-params.ts`).
   - The results sit inside `<Suspense>`.
4. `/resources/[id]` uses **ISR**: `export const revalidate = 60` and `generateStaticParams()`, which prebuilds every item.
   - `getResource` fetches with the tag `resource:<id>`. After a loan is made or cancelled through the app, the Route Handler calls `revalidateTag` so the page refreshes at once.
   - `notFound()` is called only when the API really answers 404. If the API is unreachable, the page throws instead and gets the 500 page, which is not cached, so a sleeping API never turns into a cached "not found".
5. `/dashboard` and `/staff` are dynamic server pages. The interactive parts (the loan list, the form and the status buttons) are Client Components.
6. Unknown URLs render `not-found.tsx` with HTTP 404, inside the same layout.

**Why:**

- Every strategy matches how fresh the data must be. The full table is in `DECISIONS.md`.
- Stale stock on an ISR page is harmless, because the API checks stock atomically on every request (Q2).
- There is deliberately no `loading.tsx` in `app/` or `app/resources/`. It would wrap `[id]`, and the 404 page would then be sent with status 200.

**Examiner questions:**

1. *"How do you prove `/resources/[id]` is ISR and not SSR?"* The `next build` table in `DECISIONS.md` shows `● /resources/[id]` with Revalidate `1m`. The code is `export const revalidate = 60` plus `generateStaticParams` in `resources/[id]/page.tsx`.
2. *"What happens for an id that doesn't exist?"* `getResource` returns `null` only on an API 404 (`lib/resources.ts`). The page then calls `notFound()`, which renders `resources/[id]/not-found.tsx` with status 404. `curl -w "%{http_code}"` prints 404, as recorded in progress.md.
3. *"Why isn't the whole dashboard a Client Component?"* Only the parts that need state or effects are client code (`my-loans.tsx`, `loan-request-form.tsx`). `dashboard/page.tsx` stays a Server Component: it checks the session with `auth()` and fetches the equipment options on the server.

---

## Q2(a): TanStack Query, optimistic update, rollback

**Files:** `web/src/app/providers.tsx`, `dashboard/my-loans.tsx`, `dashboard/loan-request-form.tsx`, `dashboard/loans-shared.ts`, `lib/http.ts`, `app/api/bookings/route.ts`.

**What happens:**

1. `providers.tsx` creates one `QueryClient` per browser tab, held in `useState`.
   - Retries are switched off for 4xx answers.
   - Any 401 signs the user out to `/login?reason=expired`.
2. `my-loans.tsx` runs `useQuery({ queryKey: ['bookings','mine'] })`, which calls `GET /api/bookings`, a Route Handler on the same site.
   - While loading it shows a skeleton (`aria-busy`).
   - On error it shows a message with a Retry button.
3. `loan-request-form.tsx` uses `useMutation`:
   - `onMutate` cancels any running fetch of the list, saves the current list, and inserts an optimistic "Pending" row with `setQueryData`.
   - `onError` puts the saved list back (the **rollback**) and shows the API's message in a `role="alert"` paragraph beside the form. For the Thermal Camera that message is "Not enough units left". The inputs keep their values.
   - `onSettled` invalidates the query, so the list is reloaded from the server.
4. The Route Handler `POST /api/bookings` validates the body with Joi and forwards it to `POST /api/v1/bookings` with the token. It returns the API's status and message unchanged (`lib/route-helpers.ts` `errorResponse`).

Every server-side call to the API goes through `apiFetch` in `lib/api.ts`, which is wrapped in an opossum circuit breaker. A 4xx (including the 409) is the API answering correctly and never trips it; only 5xx answers and no answer at all do.

**Why:**

- The optimistic row makes the form feel instant.
- The rollback is needed because the server can still refuse, for example when another student takes the last unit first.
- The 409 message comes from the API, so the browser and the API always show the same text.

**Examiner questions:**

1. *"Show me the rollback."* `onError` in `loan-request-form.tsx` calls `queryClient.setQueryData(MY_LOANS_KEY, context?.previous)`. Proof: `web/e2e/rollback.spec.ts`, where the optimistic row disappears and the alert reads "Not enough units left", and the unit test `loan-request-form.test.tsx`.
2. *"Why `cancelQueries` in `onMutate`?"* A list fetch still running could finish after the optimistic insert and overwrite it with the old list.
3. *"Where does the 409 come from?"* `server/src/modules/loans/loans.service.js`: one `findOneAndUpdate` with `availableQuantity: { $gte: quantity }`. When no document matches, the service throws 409 "Not enough units left". Two students can never both get the last unit; `server/tests/concurrency.test.js` races eight of them.

---

## Q2(b): NextAuth, middleware, role checked again

**Files:** `web/src/auth.config.ts`, `web/src/auth.ts`, `web/src/middleware.ts`, `web/src/app/login/login-form.tsx`, `web/src/app/staff/page.tsx`, `web/src/lib/route-helpers.ts`, diagram `docs/diagrams/auth-flow.png`.

**What happens:**

1. The login form calls `signIn('credentials', { redirect: false })`.
2. In `auth.ts`, the Credentials provider's `authorize` posts the username and password to `POST /api/v1/auth/login`.
   - On 200 it returns `{ id, name, role, accessToken, accessTokenExpires }`. The expiry is read from the API JWT's own `exp`.
   - On 401 it raises `invalid_credentials`, which the form shows as "Wrong username or password".
3. `auth.config.ts`:
   - The `jwt` callback copies the role and the API token into the encrypted session cookie, and returns `null` (signed out) once the token has expired.
   - The `session` callback exposes only id, name and role to the browser.
4. `middleware.ts` runs on every request (Node.js runtime):
   - It sets the `x-correlation-id`.
   - A signed-out visit to `/dashboard` or `/staff` is redirected to `/login?callbackUrl=...`.
   - A signed-in user who is not staff is redirected from `/staff` to `/forbidden`.
5. **Role checked again on the server.**
   - `staff/page.tsx` calls `auth()` and redirects if the role is not `staff`.
   - Every Route Handler is wrapped in `withRole('student' | 'staff', ...)`, which checks in this order: same Origin (else 403), then a session (else 401), then the role (else 403).
   - The API itself checks the JWT and the role once more (`server/src/middleware/authorize.js`).

**Why:**

- Middleware is a fast first gate, but a matcher mistake or a direct call to a Route Handler could bypass it. So every page and handler checks the role again.
- Keeping the API token in the encrypted cookie means browser JavaScript can never read it.

**Examiner questions:**

1. *"What stops a student calling `/api/staff/bookings` with curl?"* `withRole('staff', ...)` in `lib/route-helpers.ts` answers 403, and 401 without a session. The test is `route-handlers.test.ts`; curl results are in progress.md (Phase 5).
2. *"Is the API token visible in the browser?"* No. `GET /api/auth/session` returns only `{ user: { id, name, role }, expires }`. See the session callback in `auth.config.ts`.
3. *"What happens when the API token expires?"* The `jwt` callback returns `null`, so the user is signed out. A 401 from any Route Handler makes `providers.tsx` call `signOut` to `/login?reason=expired`, and the login page explains why.

---

## Q3: tests

**Files:** `web/src/components/__tests__/resource-card.test.tsx`, `web/src/app/dashboard/__tests__/loan-request-form.test.tsx`, `web/src/app/api/__tests__/route-handlers.test.ts`, `web/e2e/*.spec.ts`, `web/playwright.config.ts`, `server/tests/v1.test.js`.

**What happens:**

1. **Component tests** (Jest + React Testing Library, jsdom):
   - The resource card shows the right badge for "Available", "Few left" and "All lent out".
   - The loan form shows the optimistic row, rolls it back on 409 with the message, and keeps the inputs.
2. **Supertest fallback:** `route-handlers.test.ts` serves the real Route Handlers through a small Node HTTP server (`web/test/serve-route.ts`) and checks 401, 403, a bad Origin, and the 409 pass-through.
3. **Playwright:** `playwright.config.ts` starts two servers.
   - Its own API on :4100, seeded into the `cui_booking_e2e` database.
   - The production build of the web app on :3100.
   - The specs sign in, check the redirects, request a loan, and watch the 409 rollback in a real browser.
4. Root `npm test` runs the server suite (93 tests) and the web suite (22). `evidence/tests.png` is a capture of that run.

**Examiner questions:**

1. *"Does Playwright touch your real data?"* No. It seeds its own database (`E2E_MONGODB_URI`, default `cui_booking_e2e`) and Redis DB 2.
2. *"Why a Supertest fallback if you have Playwright?"* Playwright needs a browser and a full build. The Supertest test runs the same handlers in under a second, inside `npm test`.
3. *"How do the component tests avoid a real API?"* `jest.config.mjs` maps `@/auth` and `next-auth/react` to mocks in `web/test/`, and the form test replaces `fetch` per test.

---

## Q4: health, logging, deployment

**Files:** `web/src/app/api/health/route.ts`, `server/src/app.js` (`GET /health`), `web/src/lib/logger.ts`, `web/src/middleware.ts`, `server/src/middleware/correlationId.js`, `server/src/middleware/requestLogger.js`, `render.yaml`, `docs/DEPLOY.md`.

**What happens:**

1. **Health.** The web `/api/health` calls the API's `/health` with a 5 s timeout and no cache.
   - API healthy: **200** `{ status: "healthy", api: "up", ... }`.
   - API unreachable or unhealthy: **503** with `api: "down"`.
   - `evidence/health.txt` holds both, with the API really stopped for the 503.
2. **Logging.** The middleware picks or creates `x-correlation-id` and logs one Pino line.
   - The Route Handler logs with the same id and sends it on to the API.
   - The API keeps it in AsyncLocalStorage, so every Pino line of that request carries it, and it is echoed in the response and in every error body.
   - `evidence/logs.txt` shows one id (`exam-28`) in the web and API lines.
3. **Deployment.**
   - The API runs on Render (`render.yaml`: build `npm ci --workspace server --omit=dev`, start = seed in insert-missing mode, then the server, health path `/health`).
   - MongoDB is on Atlas, with a user limited to `readWrite` on `cui_booking`.
   - The web app is on Vercel with Root Directory `web` and `API_BASE_URL` set in the Vercel settings.

**Examiner questions:**

1. *"Why does the web health route return 503 and not 200 with `api: down`?"* So that uptime monitors and load balancers, which read only the status code, see the outage. See `route.ts` and the test `health.test.ts`.
2. *"How do you follow one request across both services?"* Send `curl -H "x-correlation-id: exam-28" ...` and search both logs for `exam-28`. See `evidence/logs.txt`.
3. *"Why is the live health sometimes 503?"* Render's free plan sleeps after 15 minutes; the first request wakes it in about a minute. That 503 is the honest answer while it sleeps (`docs/DEPLOY.md`, "Free plan sleep").

---

## Beyond the brief: waitlist, insights, reminders, calendar, Newman

**Files:** `server/src/modules/waitlist/waitlist.service.js`, `server/src/modules/insights/insights.service.js`, `server/src/realtime/socket.js`, `web/src/app/dashboard/waitlist.tsx`, `web/src/lib/live.tsx`, `web/src/app/staff/insights/page.tsx`, `web/src/lib/ics.ts`, `postman/cui-booking.postman_collection.json`.

**What happens:**

1. A student asks for the Thermal Camera and gets **409 "Not enough units left"**. The form then offers **Join the waitlist**, which calls `POST /api/waitlist` → `POST /api/v1/waitlist`. The answer carries the place in line.
2. When units come back (staff mark a loan returned, a loan is cancelled, or staff raise the total), `notifyWaiters` walks the queue oldest first and stops at the first student whose quantity does not fit. Each student told is marked with `findOneAndUpdate({ notifiedAt: null })`, so a student is told once even when two returns happen together.
3. The API sends `waitlist:available` to that student's room only. `LiveUpdatesProvider` shows a notice on whatever page they are on, with a link straight to the request form.
4. Staff open `/staff/insights`. One API call runs seven aggregation queries in parallel (`Promise.all`). Overdue loans have a **Remind** button that sends `loan:reminder` to the student.
5. "Add return date to calendar" downloads an `.ics` file built by `web/src/lib/ics.ts`.
6. In CI, Newman runs the Postman collection against a freshly seeded API.

**Examiner questions:**

1. *"Can a student with a small request jump the queue?"* No. The walk stops at the first entry that does not fit (test "strict first-come order" in `server/tests/waitlist.test.js`: one free unit does not reach the student behind someone waiting for two).
2. *"Does the waitlist reserve the units?"* No, a notice is not a hold, so stock logic and the atomic 409 check stay exactly as they were. The student is told first and the place is kept for 24 h.
3. *"How is the weekly chart calculated?"* `$dateTrunc` with `unit: 'week', startOfWeek: 'monday'` groups loans by week in MongoDB; the service fills in weeks with no loans so there are always eight bars. The test checks that the eight weeks add up to the total number of loans.

