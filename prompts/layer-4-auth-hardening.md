# Layer 4 — Auth Hardening & Session Management (CRISP prompt)

> **Estimated time:** 45–60 min
> **Output:** Next.js middleware, cookie-based sessions, rate limiting, expanded auth tests
> **Commit message:** `Layer 4: Auth hardening, middleware, cookie sessions, rate limiting`
> **Checkpoint:** can register, log in (cookie + token), access protected features; unauthenticated requests blocked at middleware (not just route handler); rate limiter throttles auth attacks

---

## Context

**What's already done** — be careful not to redo this work:

| Already built | Where | Layer |
|---|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | `app/api/auth/*/route.ts` | 2 |
| JWT sign/verify (`jose` HS256, 7-day) | `lib/auth.ts` | 2 |
| `requireAuth(req, minRole?)` called in every protected handler | `lib/auth.ts` + each route | 2 |
| `assertOwnerOrAdmin(userId, authorId, role)` | `lib/auth.ts` | 2 |
| Bcrypt cost-12 password hashing | `lib/auth.ts` | 2 |
| Login + register pages with forms | `app/(auth)/login,register/page.tsx` | 3 |
| `AuthProvider` (Client Context, localStorage hydration) | `components/auth-provider.tsx` | 3 |
| `AuthGate` (Client redirect to /login if no token) | `components/auth-gate.tsx` | 3 |
| API client attaches `Authorization: Bearer` from localStorage | `lib/api-client.ts` | 3 |
| 16 auth/role-related tests (register, login, role enforcement, ownership) | `__tests__/integration/{auth,articles,tags}.test.ts` | 2 |

**What's missing — the actual scope of Layer 4:**

1. **Centralized middleware enforcement** for `/api/*` routes — currently every handler self-checks via `requireAuth`. Middleware adds defense-in-depth: invalid tokens get rejected at the edge before the handler runs. (Per-handler `requireAuth` stays — it's the source of role/ownership decisions; middleware is auth-only.)
2. **Cookie-based session storage** — currently login returns a JWT only in the JSON body, which Client Components stash in localStorage. This forces every protected page to be a Client Component. Adding an `httpOnly` cookie on login lets Server Components read the session via `cookies()` and SSR-render protected pages.
3. **Server session helper** — `getServerSession()` that reads the cookie in Server Components/Route Handlers.
4. **At least one page converted to Server Component** as proof — convert `/articles/[id]` (article detail) to fetch data server-side via `lib/articles.ts` directly. No flash of unauthenticated content.
5. **Rate limiting** on `POST /api/auth/login` and `POST /api/auth/register` — in-memory sliding window. Currently DOS-able.
6. **Expanded auth tests** — middleware path, cookie auth path, expired token, malformed bearer, rate-limit triggers 429.
7. **Logout cleanup** — clear the cookie too, not just localStorage.

**Stay with `jose` + JWT — do NOT migrate to NextAuth.** Our spec deliberately chose the lighter approach; switching would mean rewriting Layers 2 + 3.

Layer 3 commit: `6fa7f79`.

## Role

Senior Next.js engineer fluent in App Router middleware, Edge Runtime constraints (`jose` is edge-safe; `bcryptjs` is not), `cookies()` from `next/headers`, and rate-limit patterns.

## Instructions

1. **Cookie helpers — `lib/session-cookie.ts`:**
   - `SESSION_COOKIE = 'teamwiki_session'`
   - `setSessionCookie(token)` — used in route handlers; sets `httpOnly`, `sameSite: 'lax'`, `secure` in prod, `path: '/'`, `maxAge: 7 * 24 * 60 * 60`
   - `clearSessionCookie()` — sets `maxAge: 0`
   - `getSessionToken()` — Server-side; reads from `cookies()` (`next/headers`)

2. **Update `app/api/auth/login/route.ts` and `app/api/auth/register/route.ts`:**
   - On success, ALSO set the session cookie via `setSessionCookie(token)` — keep returning the token in JSON body for backwards compat with Layer 3 client code.

3. **Add `app/api/auth/logout/route.ts`** — `POST` clears the cookie. Returns 204.

4. **Update Layer 3 `AuthProvider.logout()`** — also call `POST /api/auth/logout` so the cookie is cleared server-side.

5. **Server session helper — `lib/server-session.ts`:**
   - `getServerSession()` → reads cookie → calls `verifyToken()` → returns `JwtPayload | null`
   - `requireServerSession(minRole?)` → throws `AuthError` if missing/invalid/insufficient role
   - For Server Components: prefer non-throwing `getServerSession()` and let the page redirect if null.

6. **Edge middleware — `middleware.ts` at repo root:**
   ```typescript
   // Runs on the Edge runtime — only `jose` (no `bcryptjs`, no Prisma).
   // Matches: /api/articles/:path*, /api/tags/:path*, /api/auth/logout
   // Skips: /api/auth/login, /api/auth/register (public)
   // For matched paths: read token from `Authorization: Bearer` OR cookie;
   //   verify with jwtVerify; if invalid → 401 JSON response; if valid, pass through.
   // Per-handler requireAuth still runs (needed for role/ownership).
   export const config = { matcher: ['/api/articles/:path*', '/api/tags/:path*', '/api/auth/logout'] }
   ```

7. **Rate limiter — `lib/rate-limit.ts`:**
   - In-memory `Map<key, { count, windowStart }>`
   - `checkRateLimit(key, { limit, windowMs })` → returns `{ allowed, retryAfter }`
   - Single-process only (per spec §2.5; document that Redis is needed for horizontal scaling)

8. **Apply rate limit in `app/api/auth/login/route.ts` and `register/route.ts`:**
   - Key: `${endpoint}:${ip}` (read IP from `x-forwarded-for` header, fallback `unknown`)
   - Limit: 10 requests per 15-minute window (per spec §2.5)
   - On exceeded: 429 with `Retry-After` header

9. **Convert `/articles/[id]` to Server Component** as proof of cookie-based SSR auth:
   - `app/(wiki)/articles/[id]/page.tsx` becomes a Server Component
   - Calls `getServerSession()` at top; if null → `redirect('/login')`
   - Calls `lib/articles.ts` `getArticleById()` directly (no fetch round-trip)
   - Renders `ArticleHeader` + `MarkdownRenderer` (Server) + `ArticleActions` (Client)
   - Remove `'use client'` and the `useEffect` data fetch
   - Other pages can stay Client for now — this proves the path

10. **Expanded auth tests — `__tests__/integration/auth-hardening.test.ts`:**
    - Login sets the session cookie (parse `Set-Cookie` from response)
    - Logout clears the cookie
    - Expired token → 401 (mint a token with `exp` in the past via `signToken` helper override)
    - Malformed bearer (`Authorization: bogus`) → 401
    - Cookie-only auth works (no Authorization header, just cookie) on a protected endpoint
    - Rate limiter: 11 rapid login attempts from same IP → last one returns 429

11. **Run full test suite** — must stay green (33 existing + new tests).

12. **Smoke test:**
    - `npm run dev`
    - Log in via `/login` → check DevTools → cookie `teamwiki_session` is set, `HttpOnly`, `SameSite=Lax`
    - Visit `/articles/[id]` directly (typed URL) → renders SSR with no client flash
    - Logout → cookie gone, localStorage cleared, redirect to `/login`
    - Manually delete `teamwiki_session` cookie via DevTools → next protected request → 401

## Style

- Middleware MUST stay edge-compatible — only `jose`, `next/server` imports allowed; NO `bcryptjs`, NO `@prisma/client`, NO `node:` modules
- Cookie name `teamwiki_session` (consistent prefix with `teamwiki_token` localStorage key)
- Rate-limit key includes the endpoint name so login + register windows are separate
- Tests for rate limiter must reset the in-memory map in `beforeEach` to avoid pollution across runs
- Server Components NEVER import from `lib/api-client.ts` (that's a Client module) — call `lib/articles.ts` etc. directly
- `getServerSession()` is async (uses `await cookies()` in Next 15)
- Match CLAUDE.md naming + style

## Parameters (what NOT to change)

- DO NOT migrate to NextAuth / Auth.js — we're sticking with `jose` per spec
- DO NOT remove `requireAuth` calls from route handlers — middleware is defense-in-depth, not replacement (handlers still own role/ownership decisions)
- DO NOT remove localStorage-based AuthProvider — keep it for the Client Components built in Layer 3 that still need to call the API. Cookie + localStorage coexist.
- DO NOT touch Prisma schema, migrations, seed (Layer 1 frozen)
- DO NOT touch `lib/articles.ts`, `lib/tags.ts`, `lib/revisions.ts`, `lib/search.ts`, `lib/diff.ts`, or any existing route handler beyond adding `setSessionCookie` / rate-limit calls in the two auth handlers
- DO NOT introduce CSRF tokens yet — `SameSite=Lax` is sufficient for v1; add CSRF only if we later support cross-site embedding
- DO NOT introduce token refresh — 7-day JWT, re-login on expiry is the v1 strategy (per spec architectural decision)
- DO NOT introduce email verification, password reset, magic links — out of scope per CLAUDE.md
- DO NOT use Redis or any external store for the rate limiter — in-memory only for v1, documented limitation
- DO NOT call `bcryptjs` from middleware — it's not edge-runtime safe
- DO NOT cache `JwtPayload` results in middleware — verify on every request

## Verification

### Automated
1. `npm test` → 33 existing + ~6 new tests all green
2. `npm run build` → middleware compiles for edge runtime; zero TS errors

### Manual smoke (DevTools open, Application → Cookies)
3. Visit `/login`, log in as `admin@teamwiki.local` / `admin-password`:
   - Network: response includes `Set-Cookie: teamwiki_session=...; HttpOnly; SameSite=Lax`
   - Cookie visible in DevTools, `HttpOnly` checked
   - localStorage `teamwiki_token` also set (Layer 3 path still works)
4. Type `/articles/[some-id]` directly in URL → page renders SSR (no client spinner flash)
5. Click logout → cookie gone, localStorage gone, redirected to `/login`
6. With cookie present, send `curl -X DELETE http://127.0.0.1:3000/api/articles/xxx --cookie "teamwiki_session=$COOKIE"` → 404 (auth passes via cookie, then NotFoundError because article doesn't exist) — proves cookie auth works on protected endpoints
7. Without cookie or bearer, hit `/api/articles` → 401 from middleware (not reaching the handler — confirm by checking server logs for absence of handler-level error log)

### Rate limit
8. From the same IP, hit `/api/auth/login` 11 times rapidly with bad credentials → 11th returns 429 with `Retry-After`

### Commit
9. `git add -A && git commit -m "Layer 4: Auth hardening, middleware, cookie sessions, rate limiting"`
