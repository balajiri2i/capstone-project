---
title: API Conventions
tags: [onboarding, security]
---

# API Conventions

All internal REST APIs follow these conventions.

## Authentication

Every request must include a bearer token:

```
Authorization: Bearer <jwt>
```

Tokens are issued by `POST /api/auth/login` and expire after 7 days.

## Error responses

All errors return a consistent envelope:

```json
{
  "error": "VALIDATION",
  "message": "Human-readable description",
  "details": [...]
}
```

Status codes: `400` bad request, `401` unauthenticated, `403` forbidden, `404` not found, `422` validation failure, `429` rate limited.

## Pagination

List endpoints use cursor-based pagination:

```
GET /api/articles?limit=20&cursor=<lastId>
```

Response: `{ data, nextCursor, total }`.

## Rate limits

- Auth endpoints: 10 requests per 15 minutes per IP
- All other API routes: 300 requests per minute per IP
