# TeamWiki

Internal knowledge-management platform. Collaborative Markdown authoring with revision history, tag-based organization, role-based access control, full-text search, and local document import via MCP.

## Quick Start (< 5 min)

**Prerequisites:** Docker, Node.js 22+

```bash
# 1. Clone and install
git clone <repo-url> teamwiki && cd teamwiki
npm install

# 2. Start Postgres
docker compose up -d

# 3. Configure environment
cp .env.example .env
# .env is pre-filled for local Docker — no edits needed for dev

# 4. Apply migrations + seed sample data
npx prisma migrate deploy
npx prisma db seed

# 5. Start the dev server
JWT_SECRET=$(openssl rand -base64 32) npm run dev
# → http://localhost:3000
```

Log in with seeded credentials:
- **Admin:** `admin@teamwiki.local` / `admin-password`
- **Editor:** `editor@teamwiki.local` / `editor-password`
- **Viewer:** `viewer@teamwiki.local` / `viewer-password`

---

## Architecture

```
Browser
  │  JWT (localStorage) + HttpOnly cookie
  ▼
Next.js 15 App Router (port 3000)
  ├── middleware.ts          Edge runtime — JWT verify + 300 req/min rate limit
  ├── app/(auth)/            Login, Register pages
  ├── app/(wiki)/            Articles, Revisions pages  [AuthGate]
  └── app/api/               REST API route handlers (Node.js runtime)
        ├── auth/            register, login, logout
        ├── articles/        CRUD, bulk import, revisions
        └── tags/            CRUD

app/api → lib/ (business logic)
  ├── lib/articles.ts        create, update, delete, list, bulk import
  ├── lib/revisions.ts       create, list (cursor-paginated)
  ├── lib/tags.ts            createOrGet, list, delete
  ├── lib/search.ts          PostgreSQL full-text search via tsvector
  ├── lib/auth.ts            bcrypt, JWT sign/verify, requireAuth
  └── lib/diff.ts            unified diff generation

lib/ → Prisma ORM → PostgreSQL 16
  ├── User (ADMIN | EDITOR | VIEWER)
  ├── Article (tsvector FTS, GIN index, trigger)
  ├── Tag  ─── Article  (M2M implicit join)
  └── Revision (append-only, cascade delete)
```

---

## Setup

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | 256-bit secret — `openssl rand -base64 32` |
| `ALLOWED_ORIGIN` | No | CORS allowed origin (default: `http://localhost:3000`) |
| `BCRYPT_COST` | No | bcrypt cost factor (default: 12; use 4 for tests) |
| `NODE_ENV` | No | `production` enables `Secure` cookie flag |

`.env` is gitignored. `.env.example` is committed as a template.

### Database

```bash
docker compose up -d                    # start Postgres 16
npx prisma migrate deploy               # apply all migrations
npx prisma db seed                      # seed sample data
npx prisma studio                       # browse data at localhost:5555
```

To reset: `npm run db:reset`

---

## Development

```bash
npm run dev          # dev server  http://localhost:3000
npm run build        # production build
npm run typecheck    # tsc --noEmit
npm run lint         # next lint --max-warnings=0
npm test             # Jest (98 tests)
npm test -- --coverage   # with coverage report
```

### Test database

Tests run against `teamwiki_test` (separate database, auto-created by Docker). Configuration in `.env.test`.

---

## API

See [docs/API.md](docs/API.md) for full endpoint documentation.

Base URL: `http://localhost:3000/api`  
Authentication: `Authorization: Bearer <token>` or `teamwiki_session` cookie

Quick reference:

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /auth/register | — | Create account (returns JWT) |
| POST | /auth/login | — | Log in (returns JWT + sets cookie) |
| POST | /auth/logout | Any | Clear session cookie |
| GET | /articles | Any | List / search articles |
| POST | /articles | EDITOR+ | Create article |
| GET | /articles/:id | Any | Get article |
| PUT | /articles/:id | EDITOR (own) / ADMIN | Update article |
| DELETE | /articles/:id | ADMIN | Delete article |
| GET | /articles/:id/revisions | Any | Revision history |
| POST | /articles/bulk | EDITOR+ | Bulk import (max 50) |
| GET | /tags | Any | List all tags |
| POST | /tags | EDITOR+ | Create tag (idempotent) |
| DELETE | /tags/:id | ADMIN | Delete tag |

---

## Local Document Import (MCP)

Import a local directory of Markdown files as articles in one Claude session:

1. Ensure `npm run dev` is running
2. Get an EDITOR+ token: `POST /api/auth/login`
3. Open Claude Code in this repo (`.mcp.json` auto-detected)
4. Paste this prompt:

```
Read all .md files in ./docs/sample-import. For each file, parse YAML
frontmatter for title and tags, then call POST http://localhost:3000/api/articles/bulk
with Authorization: Bearer <YOUR_TOKEN> and the batch payload.
Report the import summary.
```

See `CLAUDE.md` → "Local Document Import" for full instructions.

---

## Project structure

```
.
├── app/                   Next.js App Router pages + API
│   ├── (auth)/            Login, Register
│   ├── (wiki)/            Article pages (AuthGate-protected)
│   └── api/               REST handlers (thin — delegate to lib/)
├── components/
│   ├── ui/                Button, Input, Badge, Card, Modal, Spinner, Alert
│   └── wiki/              Domain components (ArticleCard, RevisionDiff, …)
├── lib/                   Business logic (framework-agnostic)
├── types/                 Zod schemas (shared client + server)
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── __tests__/
│   ├── unit/              Pure function tests (no DB)
│   └── integration/       API tests against real teamwiki_test DB
├── docs/                  API.md, SPEC.md, SECURITY-AUDIT.md, sample-import/
├── prompts/               CRISP layer prompts for reproducing each build layer
├── .claude/commands/      Custom Claude Code slash commands
├── middleware.ts          Edge: JWT verify + rate limiting
├── next.config.ts         CORS + security headers
└── .mcp.json              Filesystem MCP server config
```

---

## Security

- JWT (HS256, 7-day expiry) — signed with `JWT_SECRET`
- HttpOnly session cookie (Layer 4+) + localStorage fallback
- bcrypt cost 12 for passwords
- `requireAuth` on every protected handler; `assertOwnerOrAdmin` for article ownership
- CORS restricted to `ALLOWED_ORIGIN`; security headers on all routes
- Rate limiting: 10 req/15min on auth endpoints; 300 req/min on API (in-memory, single-process)
- Markdown sanitized with `rehype-sanitize` at render time
- All SQL via Prisma parameterized queries; raw queries use tagged template literals

See [docs/SECURITY-AUDIT.md](docs/SECURITY-AUDIT.md) for the full audit report.

---

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) on every push/PR to `main`:

```
Test → Build → Security
```

- **Test:** type-check, lint, 98 Jest tests, ≥90% coverage
- **Build:** `next build` — zero TypeScript/ESLint errors
- **Security:** `npm audit --audit-level=high`

Required GitHub secrets: `JWT_SECRET`

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15, React 19, TypeScript 5 |
| Database | PostgreSQL 16, Prisma 6 |
| Auth | `jose` (JWT HS256), `bcryptjs` (cost 12) |
| Validation | Zod 3 |
| Styling | Tailwind CSS 3, clsx, tailwind-merge, cva |
| Markdown | `react-markdown`, `rehype-sanitize`, `remark-gfm`, `@uiw/react-md-editor` |
| Testing | Jest 29, ts-jest, React Testing Library |
| CI | GitHub Actions |
| MCP | `@modelcontextprotocol/server-filesystem` |
