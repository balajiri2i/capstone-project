# Layer 5 — MCP Integration (CRISP prompt)

> **Estimated time:** 20 min
> **Output:** `.mcp.json`, sample import docs, CLAUDE.md update
> **Commit message:** `Layer 5: MCP integration — filesystem server + bulk import workflow`
> **Checkpoint:** MCP server configured; bulk import demonstrated end-to-end; CLAUDE.md documents the workflow

---

## Context

TeamWiki, post-Layer 4. All 13 API endpoints are live, JWT auth + cookies work, rate limiting is in. The one remaining spec feature is MCP integration: an operator with Claude Code access can import a local directory of Markdown files as TeamWiki articles in a single session.

The infrastructure is already in place:
- `POST /api/articles/bulk` — accepts up to 50 articles with `tagNames` by name (Layer 2, tested)
- `lib/articles.ts bulkImport()` — creates tags on the fly, partial-success reporting
- `.env.example` documents `JWT_SECRET` and `DATABASE_URL`

What's missing:
1. `.mcp.json` — tells Claude Code / Claude Desktop which MCP server to start
2. Sample Markdown files to import — proves the workflow works
3. CLAUDE.md "Local Document Import" section — step-by-step operator instructions

## Role

Senior platform engineer configuring MCP tooling for internal developer workflows.

## Instructions

1. **Create `.mcp.json`** at the repo root:
   - Server: `@modelcontextprotocol/server-filesystem`
   - Restrict the `args` path to `./docs/sample-import` (relative, scoped — do NOT allow root `/`)
   - Use `npx -y` so no pre-install needed

2. **Create `docs/sample-import/`** with 4 realistic `.md` files:
   - Each file has optional YAML frontmatter with `title` and `tags` fields
   - Content must include at least one FTS-testable sentinel word per file
   - Mix of files: with frontmatter, without frontmatter (bare filename → title)
   - Example files: `deployment-guide.md`, `api-conventions.md`, `incident-runbook.md`, `onboarding-checklist.md`

3. **Update `CLAUDE.md`** — add a "Local Document Import" section with:
   - Prerequisites (dev server running, valid EDITOR+ JWT)
   - How Claude orchestrates the import (read files → parse frontmatter → POST bulk)
   - Exact prompt to paste into Claude Code to trigger the import
   - Note about `.mcp.json` path restriction and how to expand it

4. **Write a self-contained integration smoke-test** that calls `bulkImport()` directly with the sample doc content to verify the workflow works without needing the actual MCP server running. Place in `__tests__/integration/mcp-import.test.ts`.

## Style

- `.mcp.json` is committed (no secrets — only a command and a path)
- Frontmatter: standard YAML block (`---` delimiters) at top of file
- CLAUDE.md update: clear numbered steps, copy-paste ready prompt, ≤ 30 lines
- Test: calls `bulkImport` directly (not via API route), verifies `imported === 4`, verifies tags created

## Parameters

- DO NOT add MCP to `package.json` dependencies — `npx -y` handles the install on demand
- DO NOT allow root `/` as the filesystem path — always scope to a subdirectory
- DO NOT change any route handler, lib file, or schema
- The bulk import test must reset the database in `beforeEach` and disconnect in `afterAll`

## Verification

1. `cat .mcp.json` — shows filesystem server config with scoped path
2. `ls docs/sample-import/` — 4 `.md` files present
3. `npm test -- --testPathPattern=mcp-import` — passes (bulkImport creates 4 articles + tags)
4. CLAUDE.md "Local Document Import" section present with step-by-step instructions
5. `git add -A && git commit -m "Layer 5: MCP integration — filesystem server + bulk import workflow"`
