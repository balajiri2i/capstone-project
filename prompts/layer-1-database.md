# Layer 1 — Database & Schema (CRISP prompt)

> **Estimated time:** 30 min
> **Output:** `prisma/schema.prisma` + 2 migrations + `prisma/seed.ts`
> **Commit message:** `Layer 1: Database schema and seed data`

---

## Context

TeamWiki greenfield project — Next.js 15 + TypeScript + Prisma + PostgreSQL. Repo has `CLAUDE.md` (architecture, conventions, security, CI/CD) and `docs/SPEC.md` (data model in §2.1, API contracts §2.2, testing §2.7) committed on `master`. No code yet; `package.json` is bare. Schema is 4 models — User, Article, Tag, Revision — with Article↔Tag M2M, Article→Revision cascade, and a `tsvector` column on Article maintained by a trigger + GIN index.

## Role

Senior backend engineer fluent in Prisma raw migrations and PostgreSQL full-text search.

## Instructions

Implement Layer 1 — schema, migrations, seed, verification.

1. Install `prisma`, `@prisma/client`, `tsx`, `bcryptjs`, `@types/bcryptjs` into existing `package.json`
2. `npx prisma init` (creates `prisma/` and `.env`)
3. Write `prisma/schema.prisma` with the 4 models exactly as docs/SPEC.md §2.1 specifies — include `searchVector Unsupported("tsvector")?` on Article
4. `npx prisma migrate dev --name init`
5. `npx prisma migrate dev --create-only --name add_search_vector` → fill the SQL file with: `ALTER TABLE` to add tsvector column, backfill `UPDATE`, `CREATE INDEX ... USING GIN`, trigger function `article_search_vector_update()`, and `BEFORE INSERT OR UPDATE` trigger (exact SQL in docs/SPEC.md Phase 1)
6. `npx prisma migrate dev` to apply
7. Write `prisma/seed.ts`: 3 users (ADMIN/EDITOR/VIEWER), 5 tags, 8 articles with sentinel keywords for FTS verification (`kubernetes-onboarding`, `incident-postmortem-q3`), 2–3 revisions per article. Use `upsert` for idempotency
8. Add `"prisma": { "seed": "tsx prisma/seed.ts" }` to `package.json` and a `db:seed` script
9. `npx prisma db seed`

## Style

- Match CLAUDE.md conventions: kebab-case files, TypeScript `strict`, no `any`
- Seed uses `bcryptjs` cost factor 4 for speed (production = 12)
- Migration SQL: explicit types, named indexes (`Article_searchVector_idx`), no IF EXISTS guards (Prisma owns drift)
- Seed file: top-level `async main()`, errors logged, `prisma.$disconnect()` in `finally`

## Parameters (what NOT to change)

- DO NOT scaffold Next.js — that's a separate layer; Layer 1 is Prisma-only
- DO NOT create `lib/prisma.ts` singleton — Layer 2 territory (auth/API)
- DO NOT insert `searchVector` in seed rows — the trigger populates it
- Tag↔Article join is implicit (Prisma `Tag[]`/`Article[]` relation); do NOT model the join table explicitly
- Revision `diff`: first revision per article = `""`; subsequent revisions can be hardcoded plausible unified-diff strings (skip the `diff` npm package in seed)

## Verification

1. `npx prisma migrate status` → all migrations applied, no drift
2. `npx prisma studio` on `localhost:5555` → 4 tables, all seed rows visible, M2M join table populated
3. In Studio's SQL or psql:
   ```sql
   SELECT id, title FROM "Article"
   WHERE "searchVector" @@ to_tsquery('english', 'kubernetes')
   ORDER BY ts_rank("searchVector", to_tsquery('english', 'kubernetes')) DESC;
   ```
   → returns the sentinel article (proves trigger + GIN index work)
4. Re-running `npx prisma db seed` succeeds (no UNIQUE violations → idempotent)
5. `git status` shows: new `prisma/schema.prisma`, two migration directories, `prisma/seed.ts`, modified `package.json`
