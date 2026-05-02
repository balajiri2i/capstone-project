# TeamWiki — Formal Specification Document

**Version:** 1.0  
**Date:** 2026-05-02  
**Author:** Balaji R  
**Status:** Approved for Implementation

---

## Table of Contents

1. [Requirements](#1-requirements)
2. [Technical Design](#2-technical-design)
3. [Implementation Plan](#3-implementation-plan)
4. [Scope Boundaries](#4-scope-boundaries)
5. [Success Criteria](#5-success-criteria)

---

## 1. Requirements

### 1.1 User Roles

| Role | Capabilities |
|---|---|
| VIEWER | Read articles, tags, revisions; search |
| EDITOR | All VIEWER capabilities + create/edit own articles, create tags |
| ADMIN | All EDITOR capabilities + delete any article, delete tags, manage users |

---

### 1.2 User Stories and Acceptance Criteria

#### Epic: Authentication

**US-01 — Register an account**
> As a new team member, I want to register with my email and password so that I can access the wiki.

Acceptance Criteria:
- [ ] POST `/api/auth/register` with valid email + password (min 8 chars) returns 201 with a JWT and user object
- [ ] Registering with an already-used email returns 409 Conflict
- [ ] Passwords shorter than 8 characters return 422 Unprocessable Entity
- [ ] Password is never returned in any API response
- [ ] New accounts default to VIEWER role

---

**US-02 — Log in**
> As a returning user, I want to log in with my credentials so that I can access protected features.

Acceptance Criteria:
- [ ] POST `/api/auth/login` with valid credentials returns 200 with a JWT
- [ ] Wrong password returns 401 Unauthorized (no hint about which field is wrong)
- [ ] JWT encodes userId, email, and role
- [ ] JWT is valid for 7 days

---

#### Epic: Article Management

**US-03 — Browse articles**
> As a VIEWER, I want to see a paginated list of all articles so that I can find relevant documentation.

Acceptance Criteria:
- [ ] GET `/api/articles` returns paginated results (default 20 per page)
- [ ] Response includes article title, author email, tags, and updatedAt (not full content)
- [ ] Cursor-based pagination: passing `?cursor=<id>` returns the next page
- [ ] `total` count is included in the response

---

**US-04 — Search articles**
> As a VIEWER, I want to search articles by keyword so that I can quickly find relevant content.

Acceptance Criteria:
- [ ] GET `/api/articles?q=keyword` returns only articles containing the keyword in title or content
- [ ] Results are ranked by relevance (PostgreSQL `ts_rank`)
- [ ] Search uses full-text search index, not `LIKE` (verified by query plan)
- [ ] Filtering by tag (`?tag=tagname`) can be combined with search

---

**US-05 — Read an article**
> As a VIEWER, I want to read an article rendered from Markdown so that I can understand its content.

Acceptance Criteria:
- [ ] GET `/api/articles/:id` returns the article with content, author, tags
- [ ] The frontend renders Markdown including GFM tables, code blocks, strikethrough
- [ ] Rendered HTML is sanitized (no `<script>`, no `javascript:` hrefs)
- [ ] Unknown article ID returns 404

---

**US-06 — Create an article**
> As an EDITOR, I want to create a new article with a Markdown editor so that I can share knowledge with my team.

Acceptance Criteria:
- [ ] POST `/api/articles` with title, content, and optional tagIds creates an article and returns 201
- [ ] First revision is automatically created on article creation
- [ ] A VIEWER attempting to create an article receives 403 Forbidden
- [ ] Title max 255 chars; content required; request with empty title returns 422
- [ ] New article appears in article list immediately

---

**US-07 — Edit an article**
> As an EDITOR, I want to update my article so that I can keep information current.

Acceptance Criteria:
- [ ] PUT `/api/articles/:id` updates article and returns 200
- [ ] Every successful edit creates a new Revision with a unified diff from the previous version
- [ ] An EDITOR can only edit articles they authored; editing another user's article returns 403
- [ ] An ADMIN can edit any article
- [ ] Tag set is replaced (not merged) when `tagIds` is provided

---

**US-08 — Delete an article**
> As an ADMIN, I want to delete articles so that I can remove outdated or incorrect content.

Acceptance Criteria:
- [ ] DELETE `/api/articles/:id` returns 204 No Content
- [ ] Deleting an article cascades to delete all its revisions
- [ ] A non-ADMIN receives 403 Forbidden
- [ ] Deleting a non-existent article returns 404

---

#### Epic: Revision History

**US-09 — View revision history**
> As a VIEWER, I want to see the edit history of an article so that I can understand how it has changed over time.

Acceptance Criteria:
- [ ] GET `/api/articles/:id/revisions` returns revisions in descending chronological order
- [ ] Each revision includes: id, articleId, who created it (email), createdAt, and the unified diff
- [ ] At least the initial revision (diff = "") always exists for any article
- [ ] Revisions are paginated (cursor-based)

---

**US-10 — View a diff**
> As a VIEWER, I want to see what changed between versions so that I can understand specific edits.

Acceptance Criteria:
- [ ] The frontend RevisionDiff component renders added lines with a green background
- [ ] Removed lines are rendered with a red background
- [ ] The diff is expandable/collapsible
- [ ] The component correctly handles the empty diff case (initial revision)

---

#### Epic: Tag Management

**US-11 — Browse and filter by tags**
> As a VIEWER, I want to filter articles by tag so that I can explore content by topic.

Acceptance Criteria:
- [ ] GET `/api/tags` returns all tags
- [ ] GET `/api/articles?tag=tagname` returns only articles with that tag

---

**US-12 — Create tags**
> As an EDITOR, I want to create tags and apply them to articles so that content is organized by topic.

Acceptance Criteria:
- [ ] POST `/api/tags` with a unique name creates a tag and returns 201
- [ ] Posting a tag name that already exists (case-insensitive) returns the existing tag (idempotent)
- [ ] Tag names are max 50 characters
- [ ] Tags can be assigned to articles at create or edit time via `tagIds`

---

**US-13 — Delete tags**
> As an ADMIN, I want to delete unused tags so that the tag list stays clean.

Acceptance Criteria:
- [ ] DELETE `/api/tags/:id` removes the tag and returns 204
- [ ] Deleting a tag automatically removes it from all articles (implicit join table cleanup)
- [ ] A non-ADMIN receives 403 Forbidden

---

#### Epic: Document Import (MCP)

**US-14 — Import local Markdown files**
> As an EDITOR with Claude Code access, I want to bulk-import local Markdown files as articles so that I can migrate existing documentation into TeamWiki.

Acceptance Criteria:
- [ ] POST `/api/articles/bulk` accepts up to 50 articles in a single request
- [ ] Tags can be specified by name (not ID); new tags are created automatically
- [ ] Partial success is allowed: the response reports `imported` count and `failed[]` with error per item
- [ ] Claude can orchestrate the import via the Filesystem MCP server
- [ ] VIEWER attempting bulk import receives 403 Forbidden

---

## 2. Technical Design

### 2.1 Data Model

```
┌─────────────────────────────────┐
│              User               │
├─────────────────────────────────┤
│ id           String  PK CUID    │
│ email        String  UNIQUE     │
│ passwordHash String             │
│ role         Role    DEFAULT    │
│              VIEWER             │
│ createdAt    DateTime           │
└──────────┬───────────┬──────────┘
           │1          │1
           │           │
           │N          │N
┌──────────▼───────────┤  ┌──────────────────────────┐
│          Article     │  │          Revision         │
├──────────────────────┤  ├──────────────────────────┤
│ id           PK CUID │  │ id           PK CUID      │
│ title        String  │  │ articleId    FK→Article   │
│ content      String  │  │ content      String       │
│ searchVector tsvector│  │ diff         String       │
│ authorId     FK→User │  │ createdById  FK→User      │
│ createdAt    DateTime│  │ createdAt    DateTime     │
│ updatedAt    DateTime│  └──────────────────────────┘
└──────────┬───────────┘       (append-only, cascade delete)
           │M
           │
           │M  (implicit join table: _ArticleToTag)
┌──────────▼───────────┐
│           Tag        │
├──────────────────────┤
│ id    String  PK CUID│
│ name  String  UNIQUE │
└──────────────────────┘
```

**Key constraints:**
- `Article.searchVector` is a PostgreSQL `tsvector` column managed by a DB trigger (not Prisma), indexed with GIN.
- `Revision.diff` stores a **unified diff string** (output of `Diff.createPatch()`) from the previous revision's content. First revision stores `diff = ""`.
- `Article → Revision` cascade deletes all revisions when an article is deleted.
- Article ↔ Tag is many-to-many via Prisma implicit join table.

**Role hierarchy:**
```
ADMIN (2) > EDITOR (1) > VIEWER (0)
```

---

### 2.2 API Contracts

All responses follow these envelope types:

```typescript
// Success — list
type Paginated<T> = { data: T[]; nextCursor: string | null; total: number }

// Error — all endpoints
type ErrorResponse = { error: string; message: string; details?: unknown }
// error codes: UNAUTHORIZED | FORBIDDEN | NOT_FOUND | CONFLICT | VALIDATION | RATE_LIMITED | INTERNAL
```

Pagination query params (all list endpoints): `?limit=20&cursor=<lastId>`

---

#### Auth Endpoints

**`POST /api/auth/register`**
```
Auth:    None
Body:    { email: string, password: string (min 8, max 72) }
201:     { token: string, user: { id, email, role } }
409:     { error: "CONFLICT", message: "Email already in use" }
422:     { error: "VALIDATION", message: "...", details: ZodIssue[] }
```

**`POST /api/auth/login`**
```
Auth:    None
Body:    { email: string, password: string }
200:     { token: string, user: { id, email, role } }
401:     { error: "UNAUTHORIZED", message: "Invalid credentials" }
422:     { error: "VALIDATION", ... }
```

---

#### Article Endpoints

**`GET /api/articles`**
```
Auth:    Any role
Query:   ?q=string, ?tag=string, ?limit=number, ?cursor=string
200:     Paginated<ArticleSummary>
         ArticleSummary: { id, title, author: { email }, tags: Tag[], createdAt, updatedAt }
```

**`POST /api/articles`**
```
Auth:    EDITOR+
Body:    { title: string (max 255), content: string, tagIds?: string[] }
201:     Article (full, with tags and author)
403:     FORBIDDEN
422:     VALIDATION
```

**`GET /api/articles/:id`**
```
Auth:    Any role
200:     Article (full: id, title, content, author, tags, createdAt, updatedAt)
404:     NOT_FOUND
```

**`PUT /api/articles/:id`**
```
Auth:    EDITOR (own articles only) | ADMIN (any)
Body:    { title?: string, content?: string, tagIds?: string[] }
         (at least one field required)
200:     Article (updated)
403:     FORBIDDEN
404:     NOT_FOUND
422:     VALIDATION
Side effect: always creates a new Revision
```

**`DELETE /api/articles/:id`**
```
Auth:    ADMIN only
204:     (no body)
403:     FORBIDDEN
404:     NOT_FOUND
Side effect: cascades to delete all Revisions
```

**`GET /api/articles/:id/revisions`**
```
Auth:    Any role
Query:   ?limit, ?cursor
200:     Paginated<Revision>
         Revision: { id, articleId, content, diff, createdBy: { email }, createdAt }
404:     NOT_FOUND
```

**`POST /api/articles/bulk`**
```
Auth:    EDITOR+
Body:    { articles: Array<{ title, content, tagNames?: string[] }>, max 50 items }
200:     { imported: number, failed: Array<{ index: number, error: string }> }
403:     FORBIDDEN
422:     VALIDATION
```

---

#### Tag Endpoints

**`GET /api/tags`**
```
Auth:    Any role
200:     { data: Tag[] }
         Tag: { id, name }
```

**`POST /api/tags`**
```
Auth:    EDITOR+
Body:    { name: string (max 50) }
201:     Tag  (created)
200:     Tag  (already existed — findOrCreate semantics)
403:     FORBIDDEN
422:     VALIDATION
```

**`DELETE /api/tags/:id`**
```
Auth:    ADMIN only
204:     (no body)
403:     FORBIDDEN
404:     NOT_FOUND
```

---

### 2.3 Component Tree

```
app/layout.tsx  [Server]
  └── AuthProvider  [Client]  — context: { user, token, login(), logout() }
  └── NavBar  [Client]        — reads AuthContext; role-gated links

app/(auth)/login/page.tsx  [Server]
  └── LoginForm  [Client]
        props: none
        └── Input  [ui/]
        └── Button  [ui/]

app/(auth)/register/page.tsx  [Server]
  └── RegisterForm  [Client]
        props: none

app/(wiki)/articles/page.tsx  [Server]  — reads searchParams.q, searchParams.tag
  ├── SearchBar  [Client]     props: defaultValue: string
  ├── TagFilterBar  [Client]  props: tags: Tag[], selected: string
  ├── ArticleList  [Server]   props: articles: ArticleSummary[]
  │     └── ArticleCard  [Server]
  │           props: article: ArticleSummary
  │           └── TagBadge  [Server]  props: tag: Tag
  └── Pagination  [Client]    props: nextCursor: string | null

app/(wiki)/articles/new/page.tsx  [Server]
  └── ArticleEditor  [Client]
        props: onSubmit, isLoading
        ├── MarkdownEditor  [Client, dynamic import, ssr:false]
        ├── TagSelector  [Client]
        │     props: availableTags, selectedTagIds, onChange
        └── Button  [ui/]

app/(wiki)/articles/[id]/page.tsx  [Server]  — fetches article via lib/
  ├── ArticleHeader  [Server]
  │     props: article: Article
  │     └── TagBadge  [Server]
  ├── MarkdownRenderer  [Server]
  │     props: content: string
  └── ArticleActions  [Client]   — Edit / Delete; role-gated
        props: articleId, authorId, currentUser

app/(wiki)/articles/[id]/edit/page.tsx  [Server]
  └── ArticleEditor  [Client]
        props: initialTitle, initialContent, initialTagIds, onSubmit, isLoading

app/(wiki)/articles/[id]/revisions/page.tsx  [Server]
  └── RevisionList  [Server]
        props: revisions: Revision[]
        └── RevisionItem  [Server]
              props: revision: Revision
              └── RevisionDiff  [Client]
                    props: diff: string, createdAt: Date, createdBy: string

components/ui/
  button.tsx    — cva variants: default | destructive | outline | ghost
  input.tsx     — label + error state
  badge.tsx     — cva variants: default | secondary | destructive
  card.tsx      — generic wrapper
  modal.tsx     — [Client] portal-based
  spinner.tsx   — loading indicator
```

**Component count:** 25 distinct components (6 ui/ primitives, 19 wiki/page-level).

---

### 2.4 Key Library Files

| File | Responsibility |
|---|---|
| `lib/prisma.ts` | Prisma client singleton — only place `new PrismaClient()` is called |
| `lib/auth.ts` | `hashPassword`, `verifyPassword`, `signToken`, `verifyToken`, `requireAuth` |
| `lib/articles.ts` | `createArticle`, `updateArticle`, `deleteArticle`, `getArticleById`, `listArticles` |
| `lib/revisions.ts` | `createRevision`, `listRevisions` |
| `lib/tags.ts` | `createOrGetTag`, `deleteTag`, `listTags` |
| `lib/search.ts` | `fullTextSearch` — `prisma.$queryRaw` wrapper for `tsvector @@ to_tsquery` |
| `lib/diff.ts` | `createRevisionDiff(prev, next): string` — unified diff via `Diff.createPatch()` |
| `lib/api-client.ts` | Client-side fetch wrapper; attaches JWT from localStorage |
| `types/auth.ts` | Zod: `RegisterSchema`, `LoginSchema`; TS: `JwtPayload` |
| `types/article.ts` | Zod: `CreateArticleSchema`, `UpdateArticleSchema`, `ArticleListQuerySchema`, `BulkImportSchema` |
| `types/tag.ts` | Zod: `CreateTagSchema` |

---

### 2.5 Security Architecture

| Concern | Implementation |
|---|---|
| Authentication | JWT (jose, HS256) — 7-day expiry, signed with `JWT_SECRET` env var |
| Password storage | bcryptjs cost factor 12 — never returned in responses |
| Authorization | `requireAuth(req, minRole?)` in every protected route handler |
| Ownership check | `assertOwnerOrAdmin(userId, authorId, role)` for article edits |
| Input validation | Zod on every request body before DB access |
| XSS (Markdown) | `rehype-sanitize` with strict allowlist at render time; raw Markdown stored |
| SQL injection | Prisma parameterized queries; `$queryRaw` uses tagged template literals |
| CORS | Exact origin from `ALLOWED_ORIGIN` env var; no wildcard `*` |
| Rate limiting | In-memory sliding window: 10 req/15min (auth), 300 req/min (API) |

---

### 2.6 MCP Integration Architecture

```
Developer's machine
├── Claude Code / Claude Desktop
│    └── Filesystem MCP Server (@modelcontextprotocol/server-filesystem)
│         └── Restricted to: /path/to/local/docs/
│
└── TeamWiki (running locally or remotely)
     └── POST /api/articles/bulk  ←── Claude calls this with parsed Markdown content
```

**Workflow:**
1. Claude reads `.md` files via `filesystem.read_file` (MCP tool)
2. Claude parses YAML frontmatter (title, tags) if present
3. Claude calls `POST /api/articles/bulk` with an EDITOR+ JWT
4. TeamWiki creates articles + tags, returns import summary

**Config** (`.mcp.json` at project root):
```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/docs"]
    }
  }
}
```

---

### 2.7 Testing Strategy

Four-layer test pyramid. Tests live alongside their layer; the CI pipeline runs all layers.

#### Unit (Jest, `node` env) — `__tests__/unit/`

Pure functions in `lib/`. No I/O.

| File | What to test |
|---|---|
| `diff.test.ts` | identical strings → empty diff; known change → correct +/- lines |
| `auth.test.ts` | `hashPassword` ≠ plaintext; `verifyPassword` true/false; token round-trip; expired token throws; tampered token throws |
| `search.test.ts` | correct `to_tsquery` builder for single word, phrase, multiple words |

#### Integration (Jest, `node` env, real Postgres) — `__tests__/integration/`

API route handlers tested against a real `teamwiki_test` database. **No mocks.** Each test resets relevant tables in `beforeEach` (delete in FK reverse order: revisions → articles → tags → users).

| File | Scenarios |
|---|---|
| `auth.test.ts` | register success; duplicate email 409; login success; wrong password 401 |
| `articles.test.ts` | full CRUD cycle; VIEWER cannot POST/PUT/DELETE (403); EDITOR cannot edit another's article (403); ADMIN can; cursor pagination works |
| `articles-search.test.ts` | article with unique sentinel word returned by `?q=`; unrelated article excluded; results ranked by `ts_rank` |
| `revisions.test.ts` | PUT creates new revision; GET returns desc; first revision has `diff = ""`; subsequent revisions have non-empty unified diff |
| `tags.test.ts` | create; list; delete; idempotent create (case-insensitive `findOrCreate`); cascade removal from articles on tag delete |
| `bulk-import.test.ts` | 50-article batch succeeds; partial failure reported per index; new tag names created; VIEWER returns 403 |

JWT auth helper (`__tests__/helpers/auth.ts`):
```typescript
async function createUserAndLogin(role: Role): Promise<string>
// Creates user via Prisma directly, sets role, calls /api/auth/login, returns JWT
```

#### Component (Jest, `jsdom` env, RTL) — `__tests__/component/`

User-facing behavior only. Use `getByRole` / `getByLabelText`. No snapshot tests, no Tailwind class assertions.

| Component | What to test |
|---|---|
| `LoginForm` | submits correct payload; shows error on 401; button disabled while loading |
| `ArticleEditor` | title + content fields present; submit calls `onSubmit` with form data |
| `SearchBar` | typing updates URL `?q=` after debounce |
| `TagSelector` | selecting adds tag id; deselecting removes |
| `RevisionDiff` | renders `+` lines with green; `-` lines with red; expand/collapse toggle works |

#### E2E (Playwright) — `e2e/`

Single golden-path spec (`e2e/wiki.spec.ts`):

```
register → bump role to EDITOR via Prisma → create article (with sentinel word)
  → search ?q=sentinel → assert hit → edit content → revisions page
  → assert 2 revisions → expand diff → assert changed text visible
```

#### Coverage Configuration

Jest enforced via `jest.config.ts`:

```typescript
coverageThreshold: {
  global: {
    statements: 80,
    branches: 80,
    functions: 80,
    lines: 80,
  }
},
collectCoverageFrom: [
  'lib/**/*.ts',
  'app/api/**/*.ts',
  '!**/node_modules/**',
  '!**/*.d.ts',
  '!lib/prisma.ts',          // singleton wrapper, no logic to cover
],
```

Run with `npm test -- --coverage`. CI fails if any threshold is missed.

#### What is NOT tested

- Prisma-generated query internals
- Third-party library behavior (`react-markdown`, `@uiw/react-md-editor`)
- Styling / visual regression / Tailwind class output
- Markdown rendering itself (sanitization is verified via the `<script>` E2E assertion)

---

## 3. Implementation Plan

### 3.1 Phase Breakdown

| Phase | Work | Estimate | Blocks |
|---|---|---|---|
| **0** | Scaffolding & tooling | 0.5 days | Everything |
| **1** | Data model & migrations | 1.0 day | All DB work |
| **2** | Auth system | 1.5 days | All protected endpoints |
| **3** | Core API layer | 2.0 days | Frontend, integration tests |
| **4** | Frontend pages & components | 3.0 days | Can start mid-Phase 3 |
| **5** | Test suite | 1.5 days | — |
| **6** | MCP integration | 0.5 days | Stable API |
| **7** | CI/CD pipeline | 0.5 days | — |
| **8** | Security hardening | 1.0 day | — |
| **Total** | | **~11 days** | |

---

### 3.2 Phase Details

#### Phase 0 — Scaffolding (0.5 days)

- `npx create-next-app@15 . --typescript --tailwind --eslint --app`
- Install all dependencies (see CLAUDE.md for full list)
- `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`
- Configure Jest (two projects: `node` for unit/integration, `jsdom` for components)
- Configure Playwright
- Create `lib/cn.ts`, `.env.example`

#### Phase 1 — Data Model (1 day)

- Write `prisma/schema.prisma` (all 4 models)
- `npx prisma migrate dev --name init`
- Second migration with raw SQL for `tsvector` column, GIN index, and trigger
- Verify with `npx prisma studio`
- Create `lib/prisma.ts` singleton

#### Phase 2 — Auth System (1.5 days)

- `types/auth.ts` — Zod schemas, `JwtPayload` type
- `lib/auth.ts` — hash, verify, signToken, verifyToken, requireAuth, assertOwnerOrAdmin
- `app/api/auth/register/route.ts`
- `app/api/auth/login/route.ts`
- Unit tests for `lib/auth.ts`
- Integration tests for both auth endpoints

#### Phase 3 — Core API Layer (2 days)

- `types/article.ts`, `types/tag.ts` — all Zod request schemas
- `lib/diff.ts`, `lib/articles.ts`, `lib/revisions.ts`, `lib/tags.ts`, `lib/search.ts`
- All 10 remaining route handlers (articles + tags)
- Integration tests written alongside each handler

#### Phase 4 — Frontend (3 days)

Day 5: `components/ui/` primitives, `AuthProvider`, auth pages (login, register)  
Day 6: Article list page, article detail page, `SearchBar`, `TagFilterBar`  
Day 7: Article create/edit pages, `ArticleEditor`, `RevisionList`, `RevisionDiff`

#### Phase 5 — Test Suite (1.5 days)

- Complete any integration tests deferred from Phase 3
- All component tests (LoginForm, ArticleEditor, SearchBar, TagSelector, RevisionDiff)
- E2E Playwright golden path: login → create → tag → search → edit → view revisions → verify diff

#### Phase 6 — MCP Integration (0.5 days)

- `POST /api/articles/bulk` endpoint + integration test
- `.mcp.json` config file
- Update CLAUDE.md with import workflow instructions

#### Phase 7 — CI/CD Pipeline (0.5 days)

GitHub Actions workflow at `.github/workflows/ci.yml`:

```yaml
# Triggers: push to main, all pull requests
jobs:
  test:
    - Checkout, setup Node 22, install deps
    - Start PostgreSQL service container
    - Run prisma migrate deploy
    - Run jest (unit + integration + component)
    - Upload coverage report (target: 80%+)

  build:
    needs: test
    - npx next build
    - Fail on TypeScript errors, ESLint errors

  security:
    needs: build
    - npm audit --audit-level=high
    - Run OWASP dependency check

  deploy:
    needs: security
    if: push to main only
    - Deploy to hosting platform (Vercel / Railway / Fly.io)
    - Set production env vars from GitHub Secrets
```

#### Phase 8 — Security Hardening (1 day)

- `middleware.ts` — in-memory rate limiting (10 req/15min auth, 300 req/min API)
- `next.config.ts` — CORS headers from `ALLOWED_ORIGIN` env var
- Final audit: every route handler has `requireAuth` call
- `passwordHash` excluded by `select` in all user queries
- `npm audit` — address all high/critical CVEs
- Document JWT storage rationale and rate-limit single-process caveat in CLAUDE.md

---

### 3.3 File Creation Order (Critical Path)

```
prisma/schema.prisma
  → lib/prisma.ts
    → lib/auth.ts + types/auth.ts
      → app/api/auth/*
        → lib/articles.ts + lib/diff.ts + types/article.ts
          → app/api/articles/*
            → components/ui/* + components/wiki/*
              → app/(wiki)/*
                → __tests__/* + e2e/*
                  → .github/workflows/ci.yml
```

---

## 4. Scope Boundaries

### 4.1 What TeamWiki IS

| Feature | Details |
|---|---|
| Internal wiki | Authentication required; no public/anonymous access |
| Markdown authoring | GFM support: tables, code blocks, strikethrough, links |
| Tag organization | Many-to-many article ↔ tag; filter by tag |
| Full-text search | PostgreSQL `tsvector` + GIN index; relevance-ranked |
| Revision history | Append-only; unified diff per edit; browsable in UI |
| Role-based access | VIEWER / EDITOR / ADMIN with enforced permissions |
| Local doc import | Via Filesystem MCP + `/api/articles/bulk` |
| REST API | 12 endpoints, JSON, JWT auth |

### 4.2 What TeamWiki is NOT

| Out of Scope | Reason |
|---|---|
| **Real-time collaboration** | No operational transforms, no WebSockets, no live cursors — use Notion/Confluence |
| **Public sharing links** | No anonymous access or shareable tokens |
| **File / image hosting** | No binary uploads, no attachments, no S3 integration |
| **Email / Slack notifications** | No alerts on article changes |
| **Multi-tenant / org isolation** | Single workspace per deployment; no org hierarchy |
| **CMS publishing workflows** | No drafts, scheduled publishing, or approval chains |
| **Mobile app** | Web only; no React Native, no PWA service worker |
| **Comments / reactions** | No per-article discussion thread |
| **OAuth / SSO** | Email + password only in v1; no Google/GitHub OAuth |
| **Refresh tokens** | JWT is 7-day; no token revocation store in v1 |
| **Distributed rate limiting** | In-memory only; Redis required before horizontal scaling |
| **Visual regression tests** | No screenshot / Storybook tests |

---

## 5. Success Criteria

The project is complete when all of the following are true:

### 5.1 Functional Completeness

- [ ] All 14 user stories pass their acceptance criteria
- [ ] All 12 API endpoints return correct responses for happy-path and error cases
- [ ] Full-text search returns ranked results and excludes non-matching articles
- [ ] Every article edit creates a revision with a non-empty unified diff (except first revision)
- [ ] Bulk import via MCP can import a directory of `.md` files in a single Claude session

### 5.2 Test Coverage

- [ ] `npm test` passes with zero failures
- [ ] `npm test -- --coverage` reports ≥ 80% statements, branches, functions, and lines across `lib/**` and `app/api/**` (enforced via `jest.config.ts` `coverageThreshold`)
- [ ] Excluded paths: `lib/prisma.ts` (singleton wrapper), `node_modules/`, `*.d.ts`
- [ ] All component tests pass in jsdom environment
- [ ] Playwright E2E golden path test passes against a running dev server (`npm run dev`)

### 5.3 Build & Type Safety

- [ ] `npx next build` completes with zero TypeScript errors
- [ ] `npx eslint .` produces zero errors (warnings acceptable)
- [ ] `npm audit` shows zero high or critical vulnerabilities

### 5.4 CI/CD

- [ ] GitHub Actions pipeline runs on every push and PR to `main`
- [ ] Pipeline stages: Test → Build → Security → Deploy (deploy on `main` only)
- [ ] A PR with a failing test cannot be merged (branch protection rule)
- [ ] `npm audit` failure on high/critical CVE blocks the pipeline

### 5.5 Security

- [ ] Unauthenticated request to any protected endpoint returns 401
- [ ] VIEWER attempting article creation returns 403
- [ ] EDITOR attempting to edit another user's article returns 403
- [ ] Non-ADMIN attempting deletion returns 403
- [ ] Markdown with `<script>alert(1)</script>` renders as escaped text, not executable
- [ ] Rate limiter returns 429 after threshold is exceeded on auth endpoints

### 5.6 Documentation

- [ ] `CLAUDE.md` documents stack, architecture, conventions, testing strategy, scope boundaries, and architectural decision rationale (JWT storage, rate limiting caveat)
- [ ] `docs/SPEC.md` (this document) is up-to-date with implemented behavior
- [ ] `.env.example` documents all required environment variables with descriptions
- [ ] `.mcp.json` is present and documents filesystem MCP configuration

---

*End of specification. Next step: begin Phase 0 scaffolding.*
