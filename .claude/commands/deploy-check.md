# Pre-Deployment Verification Checklist

Run these checks in order before deploying TeamWiki to any environment. Stop and fix any failure before proceeding.

## 1. Tests & Coverage

```bash
npm test -- --coverage --forceExit
```

Required thresholds (enforced in jest.config.js):
- Statements ≥ 90%
- Branches ≥ 80%
- Functions ≥ 90%
- Lines ≥ 90%

## 2. Type Safety

```bash
npm run typecheck
```

Zero errors required. Warnings are acceptable.

## 3. Lint

```bash
npm run lint
```

Zero warnings or errors (`--max-warnings=0` is configured).

## 4. Production Build

```bash
npm run build
```

Build must complete without TypeScript or ESLint errors.

## 5. Security Audit

```bash
npm audit --audit-level=high
```

Zero high or critical vulnerabilities. Investigate any new moderate vulnerabilities before deploying.

## 6. Environment Variables

Verify these are set in the target environment:

- [ ] `DATABASE_URL` — PostgreSQL connection string (production DB, not test)
- [ ] `JWT_SECRET` — 256-bit secret (`openssl rand -base64 32`), unique per environment
- [ ] `ALLOWED_ORIGIN` — exact origin of the frontend (e.g. `https://wiki.yourcompany.com`)
- [ ] `NODE_ENV=production`

## 7. Database Migrations

```bash
npx prisma migrate deploy
```

All migrations must apply cleanly. If any migration fails, do NOT proceed — roll back and investigate.

## 8. Smoke Test (against staging)

After deploying to staging:

```bash
# Login should return a token
curl -s -X POST https://staging.yourapp.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"<editor-email>","password":"<password>"}' | python3 -m json.tool

# Article list should return data
TOKEN=<token-from-above>
curl -s https://staging.yourapp.com/api/articles \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool

# Security headers should be present
curl -s -I https://staging.yourapp.com | grep -iE "x-frame|x-content|referrer"
```

## 9. Check open issues

- [ ] No unresolved HIGH or CRITICAL findings in `docs/SECURITY-AUDIT.md`
- [ ] `npm audit` report reviewed; no new moderate+ vulnerabilities since last deploy
- [ ] Changelog or PR description lists all changes in this deploy

## Deploy Gate

All 9 checks must pass. If any fail, do not deploy.
