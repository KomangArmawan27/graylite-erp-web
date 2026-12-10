# AGENTS.md

Instructions for the coding agent building the ERP front end. Read this file first, then the docs in the order listed.

## What we are building

A mobile-first web app (Vue 3, TypeScript, Tailwind CSS) for an existing metadata-driven ERP. The backend (FastAPI, `/v1`) already serves the **configuration** of every screen as JSON (menu, browsers, forms, grids, pickers, commands) and runs generic CRUD from it. This app is a **generic renderer** of that configuration.

> **There is no per-screen code.** Never write a component, route or rule for a specific screen, form, field or column (for example "Sales Order" or `doc_total`). Everything comes from the metadata. Names of real screens appear only in tests and fixtures.

The app must work well on phones first (360 px wide and up), then tablets and desktop.

## Reading order

1. `docs/01-overview-and-contract.md`: what the API gives us, what is verified, and the data rules learned from real responses
2. `docs/02-project-structure.md`: stack, folders, setup, scripts, environment
3. `docs/03-api-client-and-adapters.md`: HTTP client, auth refresh, errors, Zod schemas, adapters
4. `docs/04-ui-kit-and-mobile.md`: layout, components, Tailwind, accessibility, PWA basics
5. `docs/05-menu-and-browser.md`: menu and list screens
6. `docs/06-forms-and-grids.md`: forms, pickers, grids, formulas, saving
7. `docs/07-commands-and-flow.md`: toolbar commands and document flow (feature-flagged)
8. `docs/08-testing-and-fixtures.md`: fixtures, mocks, tests, definition of done
9. `docs/09-roadmap-and-backend-requests.md`: build order, what waits on the backend, decisions

## Golden rules

1. **Metadata-driven only.** No hardcoded `hdrId`, screen code, field or column name in application code.
2. **Validate at the boundary.** Every API response is parsed with Zod and passed through an adapter (`docs/03`). Components never read raw responses.
3. **Money and decimals are strings.** The API sends decimals as strings (`"550000.0000"`). Use `decimal.js`. Never `parseFloat` or `Number()` a money value.
4. **Dates are local dates.** Format and parse date-only values with `date-fns` in local time. Never use `toISOString()` for a date-only value (it shifts the day by the time zone).
5. **Never render untrusted HTML directly.** `v-html` is forbidden (ESLint rule). Labels with HTML (`flow_state`, label fields, captions) go through the sanitizer and parsers in `src/lib/html` (`docs/01`, `docs/04`).
6. **Send only what the metadata allows.** A save payload contains only fields with `update: true` (plus the formula exception) built from the metadata (`docs/06`). Never send display-only or readonly fields.
7. **Server is the source of truth after a save.** Replace local form state with the server's response. Do not merge or recompute totals from it.
8. **Do not invent endpoints.** Use only the endpoints in `docs/01`. Features whose backend is not verified are behind feature flags (`docs/07`, `docs/09`), off by default.
9. **Do not change the backend or its contract.** If something is missing or wrong, write it in `docs/09` under "Backend requests" and continue with the documented workaround.
10. **Mobile first and accessible.** Design at 360 px, touch targets at least 44 px, inputs at least 16 px, labels for every input, visible focus. Test at 360x640 and 390x844 as well as desktop.
11. **No secrets in the repo and none in logs.** Never log tokens, passwords or request bodies with personal data.

## Setup

Node.js 20 LTS or newer. Use one package manager (npm or pnpm) and commit its lockfile.

```bash
npm install
cp .env.example .env.local      # see docs/02 for the variables
npm run dev                     # http://localhost:5173, proxies /v1 to the backend
npm run test                    # unit and component tests (Vitest)
npm run e2e                     # Playwright, phone viewports (uses mocks by default)
npm run lint && npm run typecheck
npm run build
```

## Conventions

- TypeScript `strict`. Vue 3 `<script setup lang="ts">`. Composition API only.
- One feature per folder under `src/features/` (`docs/02`). Shared pieces live in `components/`, `composables/` and `lib/`.
- Tailwind utility classes in templates. No other CSS framework. Extract a component, not a custom CSS class.
- Server data through TanStack Query; client state (auth, UI, form drafts) through Pinia. No server data in Pinia stores except the form being edited.
- File names: `PascalCase.vue` for components, `camelCase.ts` for modules.
- Commit messages say what changed and why. One concern per commit.

## Working on a task

1. Read the relevant doc and the "not verified" notes that touch it.
2. Start from fixtures: use or add JSON in `src/mocks/fixtures/` and a unit test first (`docs/08`).
3. Build the feature against the mock API. Then check it against the real backend if available.
4. Run lint, typecheck and tests. Check the screen at 360 px and at desktop width.
5. Update the docs if you learned something about the API (`docs/01`) or found a backend problem (`docs/09`).

## Definition of done

- Types, lint and tests pass. New behavior has a unit or component test; user flows have an e2e test.
- Works at 360 px and at desktop width, with loading, empty and error states.
- No raw HTML rendering, no `parseFloat` on money, no `toISOString()` on dates.
- Works for a screen the code has never seen (try a second fixture, not only the pilot).
- Features that depend on unverified backend behavior are behind a flag.
