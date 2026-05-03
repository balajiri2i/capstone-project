# Add Feature

Scaffold a complete new feature for TeamWiki following the established patterns. A "feature" means a new API endpoint (or group of endpoints) with business logic, types, and tests.

## Usage

Describe the feature you want to add. Example:
- "Add `GET /api/articles/:id/tags` — list tags on a specific article"
- "Add `PATCH /api/users/:id/role` — let ADMINs change a user's role"
- "Add `POST /api/articles/:id/duplicate` — clone an article"

## Scaffold Steps

Given the feature description, follow this exact order:

### Step 1 — Define the Zod schema in `types/`

If it's a new resource: create `types/<resource>.ts`  
If it extends articles/tags/auth: add schemas to the existing file in `types/`

```ts
// Example
export const PatchUserRoleSchema = z.object({
  role: z.enum(['VIEWER', 'EDITOR', 'ADMIN']),
})
```

### Step 2 — Write the business logic in `lib/`

Create or extend the appropriate `lib/<resource>.ts` file.

Rules:
- No DB calls outside `lib/` — never call `prisma.*` from a route handler
- Follow existing function signatures: `async function doThing(input: { ... }): Promise<ReturnType>`
- Use `NotFoundError`, `ConflictError` from `lib/api-errors.ts` for domain errors
- Use `assertOwnerOrAdmin` from `lib/auth.ts` for ownership checks

### Step 3 — Write integration tests FIRST (TDD)

Create `__tests__/integration/<resource>.test.ts` or add to existing file.

Test structure:
```ts
import { resetDatabase, disconnect } from '../helpers/db'
import { createUserAndToken, authHeader } from '../helpers/auth'

beforeEach(() => resetDatabase())
afterAll(() => disconnect())

describe('VERB /api/path', () => {
  it('happy path', async () => { ... })
  it('requires auth', async () => { expect(res.status).toBe(401) })
  it('enforces minimum role', async () => { expect(res.status).toBe(403) })
  it('returns 404 for unknown id', async () => { ... })
  it('validates input', async () => { expect(res.status).toBe(422) })
})
```

Run the tests — they should **fail** (red phase).

### Step 4 — Implement the route handler

Create `app/api/<path>/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { <businessLogicFn> } from '@/lib/<resource>'
import { <Schema> } from '@/types/<resource>'
import { handleApiError } from '@/lib/api-errors'

type Ctx = { params: Promise<{ id: string }> }  // only for dynamic routes

export async function VERB(req: Request, ctx?: Ctx) {
  try {
    const user = await requireAuth(req, 'ROLE')
    const { id } = await ctx!.params  // only for dynamic routes
    const body = Schema.parse(await req.json())  // only for POST/PUT/PATCH
    const result = await businessLogicFn({ ...body, userId: user.sub })
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    return handleApiError(err)
  }
}
```

Run tests — they should **pass** (green phase).

### Step 5 — Verify middleware coverage

Check `middleware.ts` matcher includes the new route path.  
If the new route is under `/api/articles/` or `/api/tags/`, it's already covered.  
If it's a new top-level resource (e.g. `/api/users/`), add it to the `matcher` array.

### Step 6 — Update documentation

- Add the endpoint to the API table in `CLAUDE.md`
- Add the endpoint to `docs/API.md` with request/response example
- If this adds a new user-facing page, add the component to the tree in `docs/SPEC.md §2.3`

### Step 7 — Run full suite

```bash
npm test -- --coverage
npm run typecheck
npm run lint
```

All must pass with coverage thresholds met.

## Conventions reminder

| Thing | Pattern |
|---|---|
| File names | `kebab-case.ts` |
| Function names | `camelCase` |
| Types/schemas | `PascalCase` |
| Route file | `app/api/<resource>/route.ts` or `app/api/<resource>/[id]/route.ts` |
| Lib file | `lib/<resource>.ts` |
| Test file | `__tests__/integration/<resource>.test.ts` |
| Zod schema | `<Action><Resource>Schema` (e.g. `CreateArticleSchema`) |
| Error handling | Always `try/catch` + `handleApiError(err)` |
| Auth check | First line inside `try {}` — before any DB call |
