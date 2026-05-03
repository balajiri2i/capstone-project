# TeamWiki API Reference

**Base URL:** `http://localhost:3000/api`  
**Auth:** All protected endpoints require `Authorization: Bearer <token>` or the `teamwiki_session` HttpOnly cookie.  
**Content-Type:** `application/json` for all request bodies.

---

## Common types

```ts
// Paginated list response
{ data: T[], nextCursor: string | null, total: number }

// Error response (all error status codes)
{ error: string, message: string, details?: unknown }

// Error codes
"UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "VALIDATION" | "RATE_LIMITED" | "INTERNAL"

// Role hierarchy
ADMIN > EDITOR > VIEWER
```

---

## Authentication

### POST /api/auth/register

Create a new account. New accounts default to the VIEWER role.

**Rate limit:** 10 requests per IP per 15 minutes.

**Request**
```json
{
  "email": "alice@example.com",
  "password": "securepassword"
}
```

| Field | Type | Constraints |
|---|---|---|
| `email` | string | Valid email format |
| `password` | string | 8–72 characters |

**Response `201`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "user": {
    "id": "cm0abc123",
    "email": "alice@example.com",
    "role": "VIEWER"
  }
}
```

Also sets `teamwiki_session` HttpOnly cookie.

**Errors:** `409` email already in use · `422` validation failed

---

### POST /api/auth/login

Authenticate and receive a JWT.

**Rate limit:** 10 requests per IP per 15 minutes.

**Request**
```json
{
  "email": "alice@example.com",
  "password": "securepassword"
}
```

**Response `200`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "user": {
    "id": "cm0abc123",
    "email": "alice@example.com",
    "role": "EDITOR"
  }
}
```

Also sets `teamwiki_session` HttpOnly cookie.

**Errors:** `401` invalid credentials · `422` validation failed

---

### POST /api/auth/logout

Clear the session cookie. Requires authentication (cookie or bearer token).

**Response `204`** — no body. Cookie is cleared.

---

## Articles

### GET /api/articles

List articles with optional full-text search and tag filtering.

**Auth:** Any authenticated role

**Query parameters**

| Parameter | Type | Default | Description |
|---|---|---|---|
| `q` | string | — | Full-text search query (PostgreSQL `tsvector`) |
| `tag` | string | — | Filter by tag name (case-insensitive) |
| `limit` | number | 20 | Results per page (1–100) |
| `cursor` | string | — | Cursor for next page (article ID from previous `nextCursor`) |

**Response `200`**
```json
{
  "data": [
    {
      "id": "cm0xyz",
      "title": "Kubernetes Onboarding Guide",
      "authorId": "cm0abc",
      "author": { "id": "cm0abc", "email": "admin@teamwiki.local" },
      "tags": [{ "id": "cm0tag1", "name": "infrastructure" }],
      "createdAt": "2026-05-01T10:00:00.000Z",
      "updatedAt": "2026-05-02T14:30:00.000Z"
    }
  ],
  "nextCursor": "cm0xyz",
  "total": 8
}
```

Note: `content` is not included in list responses — fetch `/api/articles/:id` for full content.

**Search example:**
```bash
curl "http://localhost:3000/api/articles?q=kubernetes&tag=infrastructure&limit=5" \
  -H "Authorization: Bearer $TOKEN"
```

---

### POST /api/articles

Create a new article. Automatically creates the first revision.

**Auth:** EDITOR or ADMIN

**Request**
```json
{
  "title": "Deployment Guide",
  "content": "# Deployment\n\nSteps to deploy...",
  "tagIds": ["cm0tag1", "cm0tag2"]
}
```

| Field | Type | Constraints |
|---|---|---|
| `title` | string | 1–255 characters |
| `content` | string | 1–100,000 characters (Markdown) |
| `tagIds` | string[] | Optional. Array of existing tag IDs |

**Response `201`**
```json
{
  "id": "cm0newid",
  "title": "Deployment Guide",
  "content": "# Deployment\n\nSteps to deploy...",
  "authorId": "cm0abc",
  "author": { "id": "cm0abc", "email": "editor@teamwiki.local", "role": "EDITOR" },
  "tags": [{ "id": "cm0tag1", "name": "infrastructure" }],
  "createdAt": "2026-05-03T09:00:00.000Z",
  "updatedAt": "2026-05-03T09:00:00.000Z"
}
```

**Errors:** `403` insufficient role · `422` validation failed

---

### GET /api/articles/:id

Get a single article with full content.

**Auth:** Any authenticated role

**Response `200`**
```json
{
  "id": "cm0xyz",
  "title": "Kubernetes Onboarding Guide",
  "content": "# Kubernetes\n\nThis guide...",
  "authorId": "cm0abc",
  "author": { "id": "cm0abc", "email": "admin@teamwiki.local", "role": "ADMIN" },
  "tags": [{ "id": "cm0tag1", "name": "infrastructure" }],
  "createdAt": "2026-05-01T10:00:00.000Z",
  "updatedAt": "2026-05-02T14:30:00.000Z"
}
```

**Errors:** `404` not found

---

### PUT /api/articles/:id

Update an article. Creates a new revision if `content` changes.

**Auth:** EDITOR (own articles only) or ADMIN (any article)

**Request** (at least one field required)
```json
{
  "title": "Updated Title",
  "content": "# Updated\n\nNew content here.",
  "tagIds": ["cm0tag1"]
}
```

Tag updates use **set semantics** — the entire tag set is replaced by the provided `tagIds`.

**Response `200`** — updated article (same shape as GET /api/articles/:id)

**Errors:** `403` forbidden (wrong role or not owner) · `404` not found · `422` validation failed

---

### DELETE /api/articles/:id

Permanently delete an article and all its revisions.

**Auth:** ADMIN only

**Response `204`** — no body

**Errors:** `403` not ADMIN · `404` not found

---

### GET /api/articles/:id/revisions

List the revision history of an article, newest first.

**Auth:** Any authenticated role

**Query parameters**

| Parameter | Default | Description |
|---|---|---|
| `limit` | 20 | Results per page (1–100) |
| `cursor` | — | Revision ID cursor for next page |

**Response `200`**
```json
{
  "data": [
    {
      "id": "cm0rev2",
      "articleId": "cm0xyz",
      "content": "# Kubernetes\n\nUpdated content.",
      "diff": "@@ -1,3 +1,3 @@\n # Kubernetes\n\n-Original content.\n+Updated content.",
      "createdById": "cm0abc",
      "createdAt": "2026-05-02T14:30:00.000Z",
      "createdBy": { "id": "cm0abc", "email": "editor@teamwiki.local" }
    },
    {
      "id": "cm0rev1",
      "articleId": "cm0xyz",
      "content": "# Kubernetes\n\nOriginal content.",
      "diff": "",
      "createdById": "cm0abc",
      "createdAt": "2026-05-01T10:00:00.000Z",
      "createdBy": { "id": "cm0abc", "email": "admin@teamwiki.local" }
    }
  ],
  "nextCursor": null,
  "total": 2
}
```

`diff` is a unified diff string (same format as `git diff`). Empty string on the first revision.

**Errors:** `404` article not found

---

### POST /api/articles/bulk

Import multiple articles in a single request. Partial success is allowed — failed items are reported without aborting the batch.

**Auth:** EDITOR or ADMIN

**Request**
```json
{
  "articles": [
    {
      "title": "Deployment Guide",
      "content": "# Deployment\n\nContent here.",
      "tagNames": ["infrastructure", "runbook"]
    },
    {
      "title": "API Conventions",
      "content": "# API\n\nContent here."
    }
  ]
}
```

| Field | Constraints |
|---|---|
| `articles` | 1–50 items |
| `title` | 1–255 characters |
| `content` | 1–100,000 characters |
| `tagNames` | Optional. Tags are created by name if they don't exist. |

**Response `200`**
```json
{
  "imported": 2,
  "failed": []
}
```

On partial failure:
```json
{
  "imported": 1,
  "failed": [
    { "index": 1, "error": "Title is required" }
  ]
}
```

**Errors:** `403` insufficient role · `422` validation failed (batch-level schema error)

---

## Tags

### GET /api/tags

List all tags ordered alphabetically.

**Auth:** Any authenticated role

**Response `200`**
```json
{
  "data": [
    { "id": "cm0tag1", "name": "infrastructure" },
    { "id": "cm0tag2", "name": "onboarding" },
    { "id": "cm0tag3", "name": "runbook" }
  ]
}
```

---

### POST /api/tags

Create a tag. **Idempotent** — if a tag with the same name (case-insensitive) already exists, it is returned rather than creating a duplicate.

**Auth:** EDITOR or ADMIN

**Request**
```json
{
  "name": "monitoring"
}
```

| Field | Constraints |
|---|---|
| `name` | 1–50 characters |

**Response `201`** (new tag) or **`200`** (existing tag)
```json
{ "id": "cm0tag5", "name": "monitoring" }
```

**Errors:** `403` insufficient role · `422` validation failed

---

### DELETE /api/tags/:id

Delete a tag. Automatically removes the tag from all articles.

**Auth:** ADMIN only

**Response `204`** — no body

**Errors:** `403` not ADMIN · `404` not found

---

## Error reference

| Status | Error code | Description |
|---|---|---|
| 400 | `VALIDATION` | Malformed request body or JSON parse error |
| 401 | `UNAUTHORIZED` | Missing, expired, or invalid token |
| 403 | `FORBIDDEN` | Authenticated but insufficient role or not article owner |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Unique constraint violated (e.g. duplicate email) |
| 422 | `VALIDATION` | Zod schema validation failure — `details` contains field-level errors |
| 429 | `RATE_LIMITED` | Too many requests — check `Retry-After` response header |
| 500 | `INTERNAL` | Unexpected server error |

---

## Rate limits

| Endpoint | Limit |
|---|---|
| `POST /api/auth/login` | 10 req / 15 min per IP |
| `POST /api/auth/register` | 10 req / 15 min per IP |
| All other `/api/*` endpoints | 300 req / min per IP |

Exceeded limits return `429` with `Retry-After: <seconds>` header.

---

## Pagination

All list endpoints use **cursor-based pagination** on the article/revision `id` field.

```bash
# Page 1
GET /api/articles?limit=20
# Response includes nextCursor: "cm0xyz"

# Page 2
GET /api/articles?limit=20&cursor=cm0xyz
# When nextCursor is null, you've reached the last page
```
