# Security Scan

Perform a targeted security review of the TeamWiki codebase. Work through each section in order and report findings.

## 1. Dependency Vulnerabilities

```bash
npm audit --audit-level=moderate
```

For each vulnerability found, report: package, severity, CVE (if available), and whether `npm audit fix` is safe.

## 2. Authentication & Authorization

Check every file matching `app/api/**/*.ts`:

For each route handler verify:
- [ ] `requireAuth(req)` or `requireAuth(req, minRole)` is called before any DB access
- [ ] Role check is appropriate (EDITOR for create/update; ADMIN for delete)
- [ ] `assertOwnerOrAdmin` is called where EDITOR-only-own-article rule applies (PUT `/api/articles/:id`)
- [ ] No route returns user data with `passwordHash` included

Report any handler that is missing auth or has wrong role.

## 3. Input Validation

Check every route that accepts a request body:

- [ ] Body is parsed through a Zod schema from `types/` before use
- [ ] String fields have `.max()` limits (prevent payload DoS)
- [ ] No `req.json()` result is used directly without parsing

Check `types/article.ts`, `types/auth.ts`, `types/tag.ts` for:
- Missing bounds on string fields
- Missing type narrowing

## 4. Injection Risks

Check all `prisma.$queryRaw` calls in `lib/`:
- [ ] Every raw query uses Prisma tagged template literals (`Prisma.sql\`...\``)
- [ ] No string concatenation is used to build SQL
- [ ] `buildTsQuery` in `lib/search.ts` only passes through alphanumeric tokens

Check all Markdown rendering:
- [ ] `MarkdownRenderer` uses `rehype-sanitize` 
- [ ] No `dangerouslySetInnerHTML` is used directly with user content

## 5. Secrets & Credentials

```bash
# Check for hardcoded secrets or API keys
grep -rn "secret\|password\|api_key\|apikey\|token" \
  --include="*.ts" --include="*.tsx" --include="*.js" \
  --exclude-dir=node_modules \
  . | grep -v "process.env\|JWT_SECRET\|test\|spec\|\.test\.\|types\|BCRYPT\|passwordHash\|password123"
```

Also verify:
- [ ] `.env` is in `.gitignore` 
- [ ] No `.env` file is committed (check `git log --all -- .env`)
- [ ] CI workflow secrets use `${{ secrets.NAME }}` without fallback defaults

## 6. CORS & Security Headers

```bash
# Start dev server and check headers
npm run dev &
sleep 3

# Security headers
curl -s -I http://localhost:3000 | grep -iE "x-frame|x-content|referrer|permissions"

# CORS with untrusted origin (should be restricted)
curl -s -I -H "Origin: https://evil.example.com" \
  http://localhost:3000/api/articles \
  -H "Authorization: Bearer dummy" | grep -i "access-control"
```

Expected: `Access-Control-Allow-Origin` should NOT match `evil.example.com`.

## 7. Rate Limiting

```bash
# Auth endpoint should return 429 after 10 requests
for i in $(seq 1 11); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/auth/login \
    -H "Content-Type: application/json" \
    -H "X-Forwarded-For: 1.2.3.4" \
    -d '{"email":"x@x.com","password":"wrong"}')
  echo "Attempt $i: $STATUS"
done
# Attempt 11 should be 429
```

## 8. Generate Report

After completing the above checks, create or update `docs/SECURITY-AUDIT.md` with:

| Severity | File | Line | Finding | Fix Applied |
|---|---|---|---|---|

Group by severity: CRITICAL → HIGH → MEDIUM → LOW → INFO.

For each finding include:
- What the vulnerability is
- Why it matters
- The fix (or accepted risk with justification)
