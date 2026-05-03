# TeamWiki — Security Audit Report

**Date:** 2026-05-03  
**Auditor:** Claude Sonnet 4.6  
**Scope:** Full codebase — all API endpoints, middleware, lib/, config  
**Methodology:** Static code review against OWASP Top 10; SPEC.md security requirements

---

## Summary

| Severity | Count | Fixed | Outstanding |
|---|---|---|---|
| HIGH | 3 | 3 | 0 |
| MEDIUM | 4 | 3 | 1 |
| LOW | 2 | 1 | 1 |
| INFO | 4 | 0 | 4 (documented design decisions) |

**All HIGH findings resolved. All MEDIUM findings either resolved or carry documented accepted risk.**

---

## Findings

### HIGH

---

#### H1 — Missing CORS headers on API routes
| Field | Value |
|---|---|
| **Severity** | HIGH |
| **File** | `next.config.ts` |
| **Line** | 1–7 (entire file before fix) |
| **Status** | ✅ FIXED |

**Finding:**  
`next.config.ts` contained only `reactStrictMode: true`. No `Access-Control-Allow-Origin` or related CORS headers were set, meaning any origin could issue cross-site requests to the API. Although cookies use `SameSite=Lax`, Bearer token requests from third-party pages were unrestricted.

**Fix applied (`next.config.ts`):**  
Added `async headers()` returning CORS headers scoped to `/api/:path*` using the `ALLOWED_ORIGIN` env var (defaults to `http://localhost:3000`). No wildcard `*` is used.

```ts
{ key: 'Access-Control-Allow-Origin', value: ALLOWED_ORIGIN },
{ key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,DELETE,OPTIONS' },
{ key: 'Access-Control-Allow-Headers', value: 'Content-Type,Authorization' },
```

---

#### H2 — Missing security response headers
| Field | Value |
|---|---|
| **Severity** | HIGH |
| **File** | `next.config.ts` |
| **Line** | 1–7 (entire file before fix) |
| **Status** | ✅ FIXED |

**Finding:**  
No `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, or `Permissions-Policy` headers were set. These headers prevent MIME-sniffing attacks, clickjacking, and cross-origin data leaks.

**Fix applied (`next.config.ts`):**  
Added security headers to all routes via `source: '/(.*)'`:

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `X-XSS-Protection` | `1; mode=block` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

---

#### H3 — No rate limiting on authenticated API endpoints
| Field | Value |
|---|---|
| **Severity** | HIGH |
| **File** | `middleware.ts` |
| **Line** | 19–50 (before fix) |
| **Status** | ✅ FIXED |

**Finding:**  
Rate limiting existed only on `POST /api/auth/login` and `POST /api/auth/register` (in route handlers). All other protected endpoints (`/api/articles/*`, `/api/tags/*`) had no request throttling. An authenticated user could issue millions of search queries or bulk-import requests without restriction.

**Fix applied (`middleware.ts`):**  
Added an in-edge sliding-window rate limiter (300 req/min per IP) that runs at the start of `middleware()` before JWT verification. Applies to all matched routes. Returns 429 with `Retry-After` header on excess.

```
POST /api/articles (editor) → burst limited to 300/min
GET  /api/articles?q=... → burst limited to 300/min
```

**Accepted limitation:** The edge-runtime `Map` is per-worker-instance. In horizontally scaled deployments, replace with a Redis-backed limiter (see CLAUDE.md).

---

### MEDIUM

---

#### M1 — Article content has no maximum length
| Field | Value |
|---|---|
| **Severity** | MEDIUM |
| **File** | `types/article.ts` |
| **Line** | 5, 12 |
| **Status** | ✅ FIXED |

**Finding:**  
`CreateArticleSchema` and `UpdateArticleSchema` validated `content: z.string().min(1)` with no upper bound. A malicious EDITOR could POST a 10 MB article body, causing excessive memory allocation in the handler, database storage growth, and slow Markdown rendering on the client.

**Fix applied (`types/article.ts`):**  
Added `MAX_CONTENT_LENGTH = 100_000` (~100 KB, approximately 50 pages of text). Both `CreateArticleSchema` and `UpdateArticleSchema` now use `.max(MAX_CONTENT_LENGTH)`.

---

#### M2 — `Retry-After` header missing from rate-limited responses
| Field | Value |
|---|---|
| **Severity** | MEDIUM |
| **File** | `app/api/auth/login/route.ts` line 18, `app/api/auth/register/route.ts` line 18 |
| **Status** | ✅ FIXED |

**Finding:**  
The `checkRateLimit` utility returns `retryAfterSeconds` but this value was discarded. The 429 responses gave clients no indication of when to retry, incentivising immediate retry loops.

**Fix applied:**  
Both auth handlers now set `Retry-After: <seconds>` on their 429 responses using the value from `checkRateLimit`.

---

#### M3 — Hardcoded JWT secret fallback in CI workflow
| Field | Value |
|---|---|
| **Severity** | MEDIUM |
| **File** | `.github/workflows/ci.yml` |
| **Line** | 36 |
| **Status** | ✅ FIXED |

**Finding:**  
The CI workflow used:
```yaml
JWT_SECRET: ${{ secrets.JWT_SECRET || 'ci-test-secret-not-for-production-xKz9mN3pQ7wR' }}
```
Although labelled "not for production", hardcoded secrets in YAML are visible in pull request diffs and workflow logs. Any token minted with the fallback secret in a test run could be verified against a build or staging environment that inadvertently used the same value.

**Fix applied (`.github/workflows/ci.yml`):**  
Removed the fallback. CI now requires `JWT_SECRET` to be set as a GitHub Actions repository secret. Tests will fail with a clear error if the secret is missing.

---

#### M4 — Full stack traces logged on unhandled errors
| Field | Value |
|---|---|
| **Severity** | MEDIUM |
| **File** | `lib/api-errors.ts` |
| **Line** | 47 |
| **Status** | ⚠️ ACCEPTED (documented) |

**Finding:**  
`handleApiError` calls `console.error('Unhandled API error:', err)` which logs the full `Error` object including stack trace to stdout. In a production environment with log aggregation, this exposes internal file paths, library versions, and call stacks to log-storage systems.

**Accepted risk:**  
For an internal tool, server-side error logging is standard practice. The stack trace never reaches the API response (the client only sees `{ error: 'INTERNAL', message: 'Internal server error' }`). Mitigation: in production, ensure log output goes to a secured aggregation system (not public storage).

**Recommended future fix:**  
Replace with a structured logger (e.g., `pino`) that strips stack frames in production and sanitises PII.

---

### LOW

---

#### L1 — Search query token count unbounded
| Field | Value |
|---|---|
| **Severity** | LOW |
| **File** | `lib/search.ts` |
| **Line** | 4–11 |
| **Status** | ✅ FIXED |

**Finding:**  
`buildTsQuery` had no limit on the number of query tokens. A request with `?q=` containing 500 words would generate a `to_tsquery` string 500 tokens long, consuming excessive CPU in PostgreSQL's query planner.

**Fix applied (`lib/search.ts`):**  
Added `MAX_SEARCH_TOKENS = 10`. Tokens beyond the 10th are silently dropped. The `ArticleListQuerySchema` already trims whitespace; this adds a hard token ceiling.

---

#### L2 — Internal `buildTsQuery` exported as `__test`
| Field | Value |
|---|---|
| **Severity** | LOW |
| **File** | `lib/search.ts` |
| **Line** | 50 |
| **Status** | ✅ FIXED |

**Finding:**  
`export const __test = { buildTsQuery }` used a double-underscore convention that could be confused with Node.js test runner exports. While not a direct vulnerability, exporting internal functions increases the attack surface and signals to auditors that the module has informal contracts.

**Fix applied:**  
Renamed to `_testOnly` to clarify intent while keeping test access.

---

### INFO (documented design decisions — no fix required)

| ID | File | Finding | Accepted Risk |
|---|---|---|---|
| I1 | `lib/api-client.ts` | JWT stored in `localStorage` — susceptible to XSS if sanitization ever fails | Mitigated by `rehype-sanitize` strict allowlist on all Markdown. HttpOnly cookie session added in Layer 4 as primary auth path. Documented in CLAUDE.md. |
| I2 | `lib/auth.ts` | 7-day JWT with no revocation store — a stolen token remains valid until expiry | Internal tool only; no anonymous access. Logout flow clears both token and cookie. Short-session (1-day) and refresh-token support deferred to v2. Documented in CLAUDE.md. |
| I3 | `lib/rate-limit.ts` | In-memory rate limiter is single-process only | Correct for single-instance deployment. Horizontal scaling requires Redis. Documented in CLAUDE.md. |
| I4 | `lib/auth.ts` | bcrypt cost 4 in `.env.test` | Test-only performance optimisation. Production cost is 12. `.env` is gitignored; `.env.test` is intentionally committed for CI reproducibility. |

---

## Checklist: OWASP Top 10 (2021)

| # | Category | Status |
|---|---|---|
| A01 | Broken Access Control | ✅ `requireAuth` + `assertOwnerOrAdmin` on every protected handler; middleware defense-in-depth |
| A02 | Cryptographic Failures | ✅ bcrypt cost 12, HS256 JWT; HttpOnly cookie; no plaintext secrets in committed code |
| A03 | Injection | ✅ Prisma parameterized queries; `$queryRaw` uses tagged template literals; `buildTsQuery` strips non-alphanumeric |
| A04 | Insecure Design | ✅ Role hierarchy enforced at lib level; ownership check; append-only revision log |
| A05 | Security Misconfiguration | ✅ (H1, H2 fixed) CORS restricted; security headers added; no debug mode in production |
| A06 | Vulnerable Components | ✅ `npm audit --audit-level=high` passes; 0 high/critical CVEs; integrated in CI |
| A07 | Auth and Session Failures | ✅ (M3 fixed) No hardcoded secrets; cookie HttpOnly+SameSite; token expiry enforced |
| A08 | Software Integrity Failures | ✅ `npm ci` (lockfile) in CI; no unpinned `@latest` in prod deps |
| A09 | Security Logging Failures | ⚠️ `console.error` logs stack traces (M4 — accepted risk); no structured audit log |
| A10 | SSRF | ✅ No server-side URL fetching; all external calls are from client-side `fetch` |

---

## Verification

```bash
# Confirm build passes with security headers
npm run build

# Confirm all tests still pass
npm test

# Confirm no high/critical vulnerabilities
npm audit --audit-level=high

# Verify security headers are served
curl -s -I http://localhost:3000 | grep -iE "x-frame|x-content|referrer"

# Verify CORS is restricted
curl -s -I -H "Origin: https://evil.com" http://localhost:3000/api/articles | grep "Access-Control"
# → should show localhost:3000, not evil.com
```
