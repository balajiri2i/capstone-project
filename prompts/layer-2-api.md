# Layer 2 — API Endpoints (CRISP prompt)

> **Estimated time:** 45 min
> **Output:** Next.js scaffold + `lib/` business logic + `types/` Zod schemas + 12 route handlers + integration tests
> **Commit message:** `Layer 2: API endpoints with validation`
> **Checkpoint:** all API integration tests pass; curl smoke tests succeed against `npm run dev`

---

## Context

TeamWiki, post-Layer 1. The Prisma schema, migrations, and seed data are in place (commit `f7512ab`); Postgres is running via `docker compose up -d`. Repo currently has no Next.js code. Layer 2 stands up the App Router, the `lib/` business-logic layer, and all 12 REST endpoints from `docs/SPEC.md §2.2`. Tests are written **before** each handler (TDD), against the real `teamwiki_test` Postgres database — never mocks. Reference sections: §2.2 (contracts), §2.4 (lib file map), §2.5 (security), §2.7 (testing strategy + coverage thresholds).

## Role

Senior Next.js engineer fluent in App Router route handlers, Zod, JWT (`jose`), and TDD against a real database.

## Instructions

1. **Scaffold Next.js** into the existing repo:
   ```bash
   npx create-next-app@15 . --typescript --tailwind --eslint --app --import-alias "@/*"
   ```
   Merge the generated `package.json` with the Layer 1 one (preserve `prisma`, `db:*` scripts, existing deps).

2. **Install runtime deps:**
   ```bash
   npm install zod@^3 jose@^5
   npm install -D jest@^29 ts-jest@^29 @types/jest @testing-library/jest-dom @types/supertest supertest dotenv@^16
   ```

3. **Create `lib/prisma.ts`** — singleton with `globalThis` cache to survive Next.js HMR (per spec §2.4).

4. **Create `types/auth.ts`** (Zod + TS):
   - `RegisterSchema`, `LoginSchema` — both `{ email, password (min 8, max 72) }`
   - `JwtPayload = { sub, email, role, iat, exp }`

5. **Create `types/article.ts` and `types/tag.ts`:**
   - `CreateArticleSchema`, `UpdateArticleSchema` (refine: at least one field), `ArticleListQuerySchema` (q, tag, limit≤100, cursor), `BulkImportSchema` (max 50)
   - `CreateTagSchema` (name min 1, max 50)

6. **Create `lib/auth.ts`:** `hashPassword`, `verifyPassword`, `signToken`, `verifyToken`, `requireAuth(req, minRole?)`, `assertOwnerOrAdmin(userId, authorId, role)`. Bcrypt cost from `BCRYPT_COST` env var (default 12, tests use 4). Throw typed `AuthError` with `code: 'UNAUTHENTICATED' | 'FORBIDDEN'`.

7. **Create `lib/diff.ts`** — `createRevisionDiff(prev, next)` via `Diff.createPatch()` from the `diff` package. Install: `npm install diff@^7 @types/diff -D`.

8. **Create `lib/articles.ts`, `lib/revisions.ts`, `lib/tags.ts`, `lib/search.ts`** with the function surface in spec §2.4. `lib/articles.ts.updateArticle` always creates a new Revision via `lib/revisions.ts.createRevision`. `lib/search.ts.fullTextSearch` uses `prisma.$queryRaw` with `to_tsquery('english', $1)` and orders by `ts_rank` desc.

9. **Test infrastructure:**
   - `.env.test` with `DATABASE_URL=postgresql://teamwiki:teamwiki_dev@127.0.0.1:5432/teamwiki_test?schema=public`
   - Create the test DB: `docker exec teamwiki-postgres createdb -U teamwiki teamwiki_test`
   - `jest.config.ts` with two projects (`node` for unit+integration, `jsdom` placeholder for Layer 3)
   - `jest.global-setup.ts` runs `prisma migrate deploy` against test DB
   - `__tests__/helpers/auth.ts` exports `createUserAndLogin(role: Role): Promise<string>` — creates user via Prisma, sets role, calls `/api/auth/login`, returns JWT
   - `beforeEach` resets tables in FK reverse order: revision → article → tag → user

10. **TDD loop (one endpoint at a time, in this order):**
    1. `POST /api/auth/register`
    2. `POST /api/auth/login`
    3. `GET /api/articles` (list + search + tag filter + pagination)
    4. `POST /api/articles`
    5. `GET /api/articles/:id`
    6. `PUT /api/articles/:id` (creates revision)
    7. `DELETE /api/articles/:id`
    8. `GET /api/articles/:id/revisions`
    9. `POST /api/articles/bulk`
    10. `GET /api/tags`
    11. `POST /api/tags` (idempotent findOrCreate)
    12. `DELETE /api/tags/:id`

    For each: write `__tests__/integration/<resource>.test.ts` first → red → implement `app/api/.../route.ts` → green → next.

11. **Run full suite:** `npm test -- --coverage`. Confirm ≥ 80% across `lib/**` and `app/api/**`.

12. **Boot dev server** and run the curl smoke tests in Verification.

## Style

- **No `any`** — use `unknown` and narrow with Zod or type guards
- **Route handlers stay thin (~20–30 lines):** parse req → call `lib/` → return `NextResponse.json(...)`. No DB calls or business logic inside route files.
- **Single error envelope:** `{ error: string, message: string, details?: unknown }`. Use a `lib/api-errors.ts` helper that maps `AuthError`, `ZodError`, and unknown errors to 401/403/422/500.
- **Cursor pagination only** — no `OFFSET`. List response shape: `{ data, nextCursor, total }`.
- **Naming:** kebab-case files, PascalCase types, camelCase functions, SCREAMING_SNAKE env vars (per CLAUDE.md).
- **Zod schemas live in `types/`** and are imported by both server (route handlers) and client (Layer 3 forms).
- **Prefer `async`/`await`**, never `.then()` chains.

## Parameters (what NOT to change)

- DO NOT touch the Prisma schema or migrations from Layer 1 — schema is frozen for this layer
- DO NOT add OAuth, refresh tokens, password reset, or email verification — JWT-only, 7-day expiry
- DO NOT mock the database in integration tests — every test runs against real `teamwiki_test` Postgres
- DO NOT create `middleware.ts` for rate limiting or CORS — that's Layer 5 (Hardening)
- DO NOT build any frontend pages or components — Layer 3 territory
- DO NOT call `new PrismaClient()` outside `lib/prisma.ts` — singleton is enforced
- DO NOT bypass `requireAuth` for "admin override" or "internal" routes — every protected handler calls it
- DO NOT return `passwordHash` in any response — exclude via Prisma `select` in every user-returning query
- Article→Tag updates use **set semantics** (replace whole tag set), not merge

## Verification

### Automated
1. `npm test -- --coverage` → all green; ≥ 80% statements/branches/functions/lines on `lib/**` and `app/api/**`
2. `npm run build` (or `npx next build`) → zero TS or ESLint errors
3. `git status` shows new: `app/`, `lib/`, `types/`, `__tests__/`, `jest.config.ts`, `jest.global-setup.ts`, `.env.test`; modified: `package.json`, `package-lock.json`

### Manual smoke (curl, requires `npm run dev`)

```bash
# 1. Login as the seeded admin
ADMIN_TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@teamwiki.local","password":"admin-password"}' | jq -r .token)

# 2. List articles
curl -s http://localhost:3000/api/articles \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data | length'   # → 8

# 3. Full-text search
curl -s "http://localhost:3000/api/articles?q=kubernetes" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data[].title'    # → "Kubernetes Onboarding Guide"

# 4. Filter by tag
curl -s "http://localhost:3000/api/articles?tag=runbook" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data | length'   # → 3

# 5. List tags
curl -s http://localhost:3000/api/tags \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data[].name'     # → 5 tags

# 6. Create + edit cycle (proves revisions work)
ARTICLE_ID=$(curl -s -X POST http://localhost:3000/api/articles \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test Article","content":"v1"}' | jq -r .id)

curl -s -X PUT http://localhost:3000/api/articles/$ARTICLE_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"v2"}' >/dev/null

curl -s http://localhost:3000/api/articles/$ARTICLE_ID/revisions \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq '.data | length'   # → 2

# 7. Auth enforcement: VIEWER cannot POST
VIEWER_TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"viewer@teamwiki.local","password":"viewer-password"}' | jq -r .token)

curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/articles \
  -H "Authorization: Bearer $VIEWER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Nope","content":"."}'                              # → 403
```

All 7 smoke checks pass → Layer 2 is done. Commit: `git add -A && git commit -m "Layer 2: API endpoints with validation"`.
