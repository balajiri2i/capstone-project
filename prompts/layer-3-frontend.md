# Layer 3 — Frontend Components and Pages (CRISP prompt)

> **Estimated time:** 60–90 min
> **Output:** Tailwind setup, 25 components (per spec §2.3), 7 pages, AuthProvider, API client
> **Commit message:** `Layer 3: Frontend components and pages`
> **Checkpoint:** all pages render and display data from the API end-to-end against `npm run dev`

---

## Context

TeamWiki, post-Layer 2. Backend is done: 12 API endpoints, 33/33 tests, JWT auth working. Curl-verified end-to-end. The frontend is empty except for a placeholder `app/page.tsx` and `app/layout.tsx` from Next.js scaffolding — no Tailwind, no components, no pages. Layer 3 builds the full UI per `docs/SPEC.md §2.3` (component tree with props), §2.4 (lib structure), and §2.5 (XSS sanitization). Server vs Client split is documented per-component in the spec — default to Server, `'use client'` only when needed.

Layer 2 commit: `14cf5bf`. Seed users available: `admin@teamwiki.local` / `admin-password`, plus `editor@` and `viewer@` (same pattern).

## Role

Senior Next.js 15 + Tailwind frontend engineer fluent in App Router server/client component splits, controlled forms, and TypeScript prop interfaces.

## Instructions

1. **Install Tailwind + UI deps:**
   ```bash
   npm install -D tailwindcss@^3 postcss autoprefixer
   npm install class-variance-authority clsx tailwind-merge
   npm install react-markdown@^9 rehype-sanitize@^6 remark-gfm@^4
   npm install @uiw/react-md-editor@^4
   ```
   *(Tailwind v3 over v4 because the v4 PostCSS plugin pipeline is still unstable as of writing; switch later if it's clean.)*

2. **Tailwind config:**
   - `tailwind.config.ts` scanning `app/**/*.{ts,tsx}` and `components/**/*.{ts,tsx}`
   - `postcss.config.js` with `tailwindcss` and `autoprefixer`
   - `app/globals.css` with `@tailwind base/components/utilities` and CSS variables for color tokens (background, foreground, primary, destructive, muted, border)
   - Import `globals.css` in `app/layout.tsx`

3. **Helper: `lib/cn.ts`** — `clsx` + `tailwind-merge` re-export.

4. **API client: `lib/api-client.ts`** — fetch wrapper that:
   - Reads JWT from `localStorage` key `teamwiki_token`
   - Attaches `Authorization: Bearer ...` and `Content-Type: application/json`
   - Throws typed `ApiError(status, code, message, details)` on non-2xx
   - Exports typed methods: `login`, `register`, `listArticles`, `getArticle`, `createArticle`, `updateArticle`, `deleteArticle`, `listRevisions`, `listTags`, `createTag`, `deleteTag`, `bulkImport`

5. **AuthProvider (`components/auth-provider.tsx`, Client):**
   - React Context with `{ user, token, login(), logout(), isLoading }`
   - On mount, hydrate from `localStorage`; verify token isn't expired (decode JWT exp client-side, no signature check needed)
   - `login(email, password)` → calls API → stores token + user → redirects to `/articles`
   - `logout()` → clears localStorage → redirects to `/login`

6. **UI primitives (`components/ui/`):**
   - `button.tsx` — `cva` variants: default | destructive | outline | ghost; sizes: sm | md | lg
   - `input.tsx` — labeled input with `error?: string` prop
   - `badge.tsx` — `cva` variants: default | secondary | destructive
   - `card.tsx` — generic wrapper (`Card`, `CardHeader`, `CardContent`, `CardFooter`)
   - `modal.tsx` — Client, portal-based, ESC to close, click-outside to close
   - `spinner.tsx` — animated SVG, sizes sm | md | lg
   - `alert.tsx` — error/info/warning variants for inline messages

7. **Domain components (`components/wiki/`):** build in dependency order
   - **Display first:**
     - `tag-badge.tsx` (Server) — props `{ tag: { id, name } }`
     - `markdown-renderer.tsx` (Server) — `react-markdown` + `remark-gfm` + `rehype-sanitize` (strict allowlist). Test with `<script>alert(1)</script>` input → must render as text.
     - `article-header.tsx` (Server) — title, author email, dates, tags, role-gated edit/delete buttons
     - `article-card.tsx` (Server) — used in list
     - `revision-diff.tsx` (Client) — parse unified diff string in render, color +/- lines, expand/collapse toggle
     - `revision-item.tsx` (Server) — wraps RevisionDiff
     - `revision-list.tsx` (Server)
   - **Forms next:**
     - `search-bar.tsx` (Client) — debounced (300ms), updates URL `?q=` via `useRouter`
     - `tag-filter-bar.tsx` (Client) — fetches tags, updates URL `?tag=`
     - `tag-selector.tsx` (Client) — multi-select chips
     - `markdown-editor.tsx` (Client) — `dynamic(() => import('@uiw/react-md-editor'), { ssr: false })`
     - `article-editor.tsx` (Client) — title input + MarkdownEditor + TagSelector + Save button; controlled, props `{ initialTitle?, initialContent?, initialTagIds?, onSubmit, isLoading }`
     - `login-form.tsx` (Client) — calls AuthProvider.login()
     - `register-form.tsx` (Client)
   - **Nav last:**
     - `nav-bar.tsx` (Client) — uses AuthProvider; shows email + role + logout if signed in, else login link
     - `pagination.tsx` (Client) — Next/Prev based on `nextCursor`
     - `article-actions.tsx` (Client) — Edit/Delete buttons, role-gated by AuthProvider context

8. **Pages (`app/`):**
   - `app/layout.tsx` — wrap with `AuthProvider` (Client) + `NavBar`
   - `app/(auth)/login/page.tsx` (Server shell) → renders `LoginForm`
   - `app/(auth)/register/page.tsx` → renders `RegisterForm`
   - `app/(wiki)/articles/page.tsx` (Server) — reads `searchParams.q`, `searchParams.tag`; calls `listArticles` via `lib/articles.ts` directly (Server Component); renders `SearchBar`, `TagFilterBar`, `ArticleList`, `Pagination`
   - `app/(wiki)/articles/new/page.tsx` — `ArticleEditor` (Client)
   - `app/(wiki)/articles/[id]/page.tsx` (Server) — fetches by id, renders `ArticleHeader` + `MarkdownRenderer` + `ArticleActions`
   - `app/(wiki)/articles/[id]/edit/page.tsx` — pre-populated `ArticleEditor`
   - `app/(wiki)/articles/[id]/revisions/page.tsx` (Server) — `RevisionList`
   - Replace placeholder `app/page.tsx` with redirect to `/articles`
   - Add `loading.tsx` and `error.tsx` files at the route group level

9. **Server Component data fetching:**
   - Server Components read the JWT from a cookie set by `AuthProvider` after login (mirror localStorage to a cookie so SSR can authenticate)
   - OR (simpler for v1): protect all `(wiki)` routes with a Client `AuthGate` wrapper that redirects to `/login` if no token in localStorage, and have the inner pages be Client Components that call the API. **Pick the second approach for speed** — defer cookie-based SSR auth to Layer 5.

10. **Loading + error states everywhere:**
    - Page `loading.tsx` with full-page Spinner
    - Page `error.tsx` with Alert + Retry button
    - Each Client form: `isLoading` disables the submit button + shows Spinner; on error, inline Alert under the form

11. **Smoke test:** `npm run dev`, walk through every page (see Verification).

## Style

- **kebab-case files**, PascalCase component exports
- **Server by default; `'use client'` only when needed** (state, effects, browser APIs, event handlers)
- **No inline styles, no custom CSS files** except `globals.css`. Tailwind utilities only.
- **`cn()` for conditional classes**, never string concatenation
- **`cva` for component variants**, never inline ternaries
- **Controlled inputs only** — every form field has `value` + `onChange`
- **Loading state:** disabled button + Spinner; **Error state:** inline Alert with `role="alert"`
- **TypeScript strict** — no `any`, no implicit returns
- **One component per file**, filename matches export

## Parameters (what NOT to change)

- DO NOT modify Prisma schema, migrations, or seed (Layer 1 is frozen)
- DO NOT modify `lib/articles.ts`, `lib/tags.ts`, `lib/auth.ts`, `lib/revisions.ts`, `lib/search.ts`, `lib/diff.ts` (Layer 2 business logic frozen)
- DO NOT modify any `app/api/*` route handler — consume them, never edit them
- DO NOT add Redux, Zustand, Jotai, or any state library — React Context is enough
- DO NOT use Server Actions for mutations — call API endpoints from Client Components via `lib/api-client.ts`
- DO NOT add WebSockets, SSE, or any real-time features (out of scope per CLAUDE.md)
- DO NOT add a CMS-style draft/publish workflow (out of scope)
- DO NOT add dark mode toggling logic (CSS variables can support it later, but no toggle in Layer 3)
- For Markdown render, use `rehype-sanitize` strict schema — never `dangerouslySetInnerHTML` directly
- For the Markdown editor, ALWAYS use `dynamic({ ssr: false })` — it accesses `window`

## Verification

### Build + types
1. `npm run build` → zero TypeScript errors, zero ESLint errors, builds successfully
2. `npm run dev` → boots without warnings about hydration mismatch

### Manual page walk
Open `http://localhost:3000/` in a browser:

1. `/` → redirects to `/articles` (or `/login` if not authenticated)
2. `/login` → form renders. Submit `admin@teamwiki.local` / `admin-password` → redirected to `/articles`
3. `/articles`:
   - 8 article cards visible, each with title, author, tags, updatedAt
   - Type "kubernetes" in search bar → list filters to 1 result after debounce
   - Click "runbook" tag filter → list filters to 3 results
   - URL reflects state: `/articles?q=kubernetes&tag=runbook`
4. Click "New Article":
   - Markdown editor renders with split preview
   - Add title, content with `# heading` and a code block, save
   - Redirected to `/articles/[newId]` showing rendered Markdown
5. On article detail:
   - Markdown renders correctly: tables (GFM), code blocks, links
   - **XSS check:** edit and put `<script>alert("xss")</script>Hello` in content → renders as text, no alert
   - Edit button visible (admin role); click → `/articles/[id]/edit` with content pre-populated
   - Save changes → revision created
6. `/articles/[id]/revisions`:
   - 2 revisions listed in desc order
   - Expand the second revision → diff renders with green added lines, red removed lines
7. Click logout → redirected to `/login`. Visiting `/articles/new` directly → redirected to `/login`
8. Log in as `viewer@teamwiki.local` / `viewer-password`:
   - Can browse all pages
   - Edit / Delete buttons are hidden (or disabled)
   - Click "New Article" → redirected away or shows "Forbidden" message

### Network sanity (DevTools open)
9. Every API call sends `Authorization: Bearer <token>` header
10. Manually delete `localStorage.teamwiki_token` → next protected request returns 401 → redirected to `/login`

### Commit
11. `git add -A && git commit -m "Layer 3: Frontend components and pages"`

All 11 checks pass → Layer 3 is done.
