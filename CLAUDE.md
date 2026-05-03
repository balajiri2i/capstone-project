# TeamWiki

## Project Description

TeamWiki is an internal knowledge-management platform for teams. It provides collaborative article authoring with version history, tag-based organization, role-based access control, and full-text search. Articles are authored in Markdown and stored with full revision trails so teams can track and diff changes over time.

---

## Architecture Overview

```
teamwiki/
├── app/                        # Next.js 15 App Router
│   ├── (auth)/                 # Auth route group (login, register)
│   ├── (wiki)/                 # Wiki route group (articles, tags, search)
│   ├── api/                    # Route handlers
│   │   ├── articles/
│   │   ├── tags/
│   │   └── auth/
│   └── layout.tsx
├── components/                 # Shared UI components
│   ├── ui/                     # Primitives (Button, Input, Badge…)
│   └── wiki/                   # Domain components (ArticleCard, RevisionDiff…)
├── lib/                        # Shared utilities and singletons
│   ├── prisma.ts               # Prisma client singleton
│   ├── auth.ts                 # Auth helpers / session logic
│   └── search.ts               # Full-text search helpers
├── prisma/
│   ├── schema.prisma           # Data model
│   └── migrations/
├── types/                      # Shared TypeScript types / Zod schemas
└── __tests__/                  # Jest + React Testing Library tests
```

### Data Model (Prisma / PostgreSQL)

| Model    | Key fields                                              |
|----------|---------------------------------------------------------|
| User     | id, email, role (ADMIN \| EDITOR \| VIEWER), createdAt  |
| Article  | id, title, content, authorId, createdAt, updatedAt      |
| Tag      | id, name (unique)                                       |
| Revision | id, articleId, content, diff, createdById, createdAt    |

Relations:
- `Article ↔ Tag` — many-to-many via implicit join table
- `Article → Revision` — one-to-many (append-only log)
- `User → Article` — one-to-many (author)

Full-text search is backed by a PostgreSQL `tsvector` column on `Article` with a GIN index, updated via a trigger.

### API Routes

| Method | Path                          | Description                    |
|--------|-------------------------------|--------------------------------|
| GET    | /api/articles                 | List / search articles         |
| POST   | /api/articles                 | Create article (EDITOR+)       |
| GET    | /api/articles/:id             | Get article                    |
| PUT    | /api/articles/:id             | Update article (EDITOR+)       |
| DELETE | /api/articles/:id             | Delete article (ADMIN only)    |
| GET    | /api/articles/:id/revisions   | List revision history          |
| POST   | /api/articles/bulk            | Bulk import (EDITOR+, max 50)  |
| GET    | /api/tags                     | List all tags                  |
| POST   | /api/tags                     | Create tag (EDITOR+)           |
| DELETE | /api/tags/:id                 | Delete tag (ADMIN only)        |
| POST   | /api/auth/register            | Register                       |
| POST   | /api/auth/login               | Login (returns JWT)            |

---

## Coding Conventions

### Naming

| Thing              | Convention              | Example                        |
|--------------------|-------------------------|--------------------------------|
| Files/directories  | kebab-case              | `article-card.tsx`             |
| React components   | PascalCase              | `ArticleCard`                  |
| Functions/vars     | camelCase               | `getArticleById`               |
| Types/interfaces   | PascalCase, no `I`-prefix | `ArticleWithTags`            |
| Prisma models      | PascalCase              | `Article`, `Revision`          |
| Env vars           | SCREAMING_SNAKE_CASE    | `DATABASE_URL`                 |
| API route files    | `route.ts` (App Router) | `app/api/articles/route.ts`    |

### File Structure Rules

- One component per file; filename matches the export name.
- Route handlers live in `app/api/`; no business logic inside — delegate to `lib/`.
- Database access only through `lib/prisma.ts` singleton — never `new PrismaClient()` elsewhere.
- Zod schemas defined in `types/` and shared between client validation and server parsing.
- No `any` — use `unknown` and narrow explicitly.
- Prefer `async`/`await` over `.then()` chains.

### Tailwind CSS

- Utility classes only — no custom CSS files except `globals.css` for CSS variables.
- Use `cn()` (clsx + tailwind-merge) for conditional class merging.
- Component variants via `cva` (class-variance-authority), not inline ternaries.

---

## Testing Strategy

### Unit Tests (Jest)

- Pure functions in `lib/` — search helpers, diff utilities, auth token logic.
- Run with: `npm test`

### Integration Tests (Jest + Prisma test DB)

- API route handlers tested against a real PostgreSQL test database (not mocked).
- Each test suite resets relevant tables in `beforeEach`.
- Test database URL set via `DATABASE_URL` in `.env.test`.

### Component Tests (React Testing Library)

- User-facing behavior only — no snapshot tests, no implementation details.
- Prefer `getByRole` and `getByLabelText` over `getByTestId`.

### E2E Tests (Playwright)

- Cover the golden paths: login → create article → tag it → search for it → view revision.
- Live in `e2e/` directory; run with `npm run test:e2e`.

### What is NOT tested

- Prisma-generated query internals.
- Third-party library behavior.
- Styling / visual regression.

---

## Security

| Concern | Implementation |
|---|---|
| Authentication | JWT via `jose` (HS256), 7-day expiry, signed with `JWT_SECRET` |
| Token storage | `localStorage` on the client (internal tool; XSS mitigated by Markdown sanitization) |
| Password hashing | `bcryptjs` cost factor 12 — `passwordHash` excluded from all user-returning queries |
| Authorization | `requireAuth(req, minRole?)` in every protected route handler |
| Ownership check | EDITORs can only edit their own articles; ADMINs can edit any |
| Input validation | Zod schemas (`types/`) parsed at the route boundary before any DB call |
| XSS (Markdown) | `rehype-sanitize` with strict allowlist at render time; raw Markdown stored |
| SQL injection | Prisma parameterized queries; `$queryRaw` only via tagged template literals |
| CORS | Exact origin from `ALLOWED_ORIGIN` env var; never `*` |
| Rate limiting | In-memory sliding window: 10 req/15min on auth, 300 req/min on other API. Single-process only — replace with Redis before horizontal scaling |

### Required environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (dev / prod) |
| `JWT_SECRET` | 256-bit secret for signing JWTs (`openssl rand -base64 32`) |
| `ALLOWED_ORIGIN` | Origin allowed in CORS responses; defaults to `http://localhost:3000` |

`.env.test` overrides `DATABASE_URL` to point at the `teamwiki_test` database.

---

## Local Document Import (MCP)

TeamWiki supports bulk import of local Markdown files via the Filesystem MCP server. This allows an operator with Claude Code access to migrate an existing docs directory into TeamWiki in a single session.

### How it works

Claude acts as the orchestrator:
1. Reads `.md` files from a local directory via the `filesystem.read_file` MCP tool
2. Parses YAML frontmatter for `title` and `tags` fields; falls back to filename-as-title if absent
3. Calls `POST /api/articles/bulk` with an EDITOR+ JWT to create articles and tags in one batch

The `POST /api/articles/bulk` endpoint (max 50 items per request) accepts tag names directly and creates any missing tags automatically. Partial success is allowed — the response reports per-item failures without aborting the batch.

### Prerequisites

- Dev (or prod) server running: `npm run dev`
- A valid EDITOR+ JWT — obtain by logging in: `POST /api/auth/login`
- Claude Code open in this repository (`.mcp.json` is auto-detected)

### MCP configuration (`.mcp.json`)

The `.mcp.json` at the project root configures the Filesystem MCP server scoped to `./docs/sample-import`. To import from a different directory, change the path argument — never use `/` or a parent directory:

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "./docs/your-docs"]
    }
  }
}
```

### Import prompt (paste into Claude Code)

```
Read all .md files in the docs/sample-import directory. For each file:
1. Parse YAML frontmatter for `title` and `tags`; if absent, derive the title from the filename
2. Collect the files into a batch of up to 50 articles

Then call POST http://localhost:3000/api/articles/bulk with:
- Header: Authorization: Bearer <YOUR_EDITOR_JWT>
- Body: { "articles": [ { "title": ..., "content": ..., "tagNames": [...] }, ... ] }

Report how many articles were imported and any failures.
```

### Sample docs

`docs/sample-import/` contains four example documents ready to import:
- `deployment-guide.md` — tags: infrastructure, runbook
- `api-conventions.md` — tags: onboarding, security
- `incident-runbook.md` — tags: postmortem, runbook
- `onboarding-checklist.md` — no frontmatter (title from filename)

---

## CI/CD

GitHub Actions pipeline (`.github/workflows/ci.yml`) runs on every push and PR:

1. **Test** — apply migrations to a Postgres service container, run unit + integration + component tests, upload coverage report (target ≥ 80%)
2. **Build** — `next build`; fail on TS or ESLint errors
3. **Security** — `npm audit --audit-level=high`
4. **Deploy** — only on push to `main`

Branch protection: a PR with failing tests or `npm audit` high/critical CVEs cannot be merged.

---

## Scope Boundaries

### What TeamWiki IS

- Internal team knowledge base with Markdown articles.
- Tag-based organization and full-text search.
- Role-based access: ADMIN, EDITOR, VIEWER.
- Per-article revision history with diffing.
- Local document import via Filesystem MCP.

### What TeamWiki is NOT

- **Not a public wiki** — no anonymous access, no public sharing links.
- **Not a real-time collaborative editor** — no operational transforms, no live cursors (use Notion/Confluence for that).
- **Not a file storage system** — no binary uploads, image hosting, or attachment management.
- **Not a CMS** — no publishing workflows, scheduled posts, or content pipelines.
- **Not a notification system** — no email/Slack alerts on article changes.
- **Not multi-tenant** — single workspace per deployment; no org/team isolation layer.
