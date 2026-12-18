# Graylite FE (`graylite-fe`)

Metadata-driven Vue 3 + TypeScript web frontend for **Graylite ERP** (`graylite-be`). Screens, tables, filters, forms, embedded grids, lookup pickers, document workflows, and commands are rendered dynamically from backend metadata with zero hardcoded screen definitions.

---

## Features

- **Authentication & Session Lifecycle**: JWT login, automatic access-token refresh rotation on `401`, `/v1/auth/me` session hydration, and route guards.
- **Hierarchical Sidebar Navigation**: Tree menu (`/v1/menu/tree` with `/v1/menu` fallback), real-time search & shortcut jumps (`Ctrl+K` / `/`), keyboard navigation, collapsible desktop rail (`Ctrl+B`), mobile drawer, and auto-collapsing Recents.
- **Browser Screens (`/b/:hdrId`)**: Cursor-based infinite pagination, dynamic typed filters (date, number, text, boolean, and expression defaults), column sorting, live search, safe HTML badge rendering, record deletion with confirmation, and responsive layout (Table view default on tablet/desktop, touch-friendly Cards view on mobile).
- **Forms & Embedded Grids (`/f/:hdrId/new`, `/f/:hdrId/:recordId`)**: Multi-tab metadata forms, dynamic combobox options, searchable lookup pickers, inline line-item grid editor, exact decimal formula recalculation (`decimal.js` + `jsep`), idempotent saves, and local IndexedDB draft autosave.
- **Document Flow States**: Live status badges, lock-aware editability, state transitions (`Posting`, `Revise`, `Void`, etc.) with confirmation dialogs, workflow state overview, and chronological transition history.
- **Screen Commands & Standalone Grids**: Metadata-driven action commands (`CommandBar`) on browsers/forms and a read-only standalone grid viewer (`/g/:hdrId`).
- **Admin Diagnostics (`/admin`)**: Role-gated dashboard displaying `/health/db` status, route latency metrics, cache hit rates, connection pool state, one-click config cache refresh, and config linter results.
- **Theme & Branding**: Class-based Dark / Light mode toggle (Dark default, persisted in `localStorage` with no flash on reload) and custom SVG favicon.

---

## Tech Stack

| Layer | Libraries |
| --- | --- |
| Framework & Build | Vue 3 (`<script setup>`), TypeScript, Vite 8, Vue Router 5 |
| Styling & UI | Tailwind CSS v4, Headless UI, Lucide Vue icons |
| State & Data Fetching | Pinia, TanStack Vue Query v5, Axios |
| Validation & Precision | Zod v4, `decimal.js`, `date-fns`, `jsep`, DOMPurify |
| Testing & Tooling | Vitest, Vue Test Utils, MSW v2, Playwright, Oxlint, ESLint, Prettier |

---

## Prerequisites

- **Node.js**: `^22.18.0` or `>=24.12.0`
- **npm**: bundled with Node.js
- **Backend** *(optional for mock mode)*: `graylite-be` running locally (default `http://127.0.0.1:8000`)

---

## Quick Start

1. **Install dependencies**

   ```sh
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env` and adjust as needed:

   ```sh
   cp .env.example .env
   ```

3. **Start the development server**

   - **Against live `graylite-be`** (Vite proxies `/v1` and `/health` to `VITE_DEV_API_TARGET`):

     ```sh
     npm run dev
     ```

   - **Offline with MSW mock API**:

     ```sh
     VITE_USE_MOCKS=true npm run dev
     ```

---

## Environment Variables

See [`.env.example`](.env.example) for defaults:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_DEV_API_TARGET` | `http://127.0.0.1:8000` | Backend origin used by Vite dev server proxy for `/v1` and `/health` |
| `VITE_API_BASE` | `/v1` | Base API path used by the Axios client |
| `VITE_USE_MOCKS` | `false` | Set to `true` to intercept API requests with Mock Service Worker (MSW) |
| `VITE_FEATURE_EDIT_EXISTING` | `false` | Legacy edit-existing toggle |
| `VITE_FEATURE_COMMANDS` | `true` | Enable/disable screen command bar (`false` to disable) |
| `VITE_FEATURE_FLOW` | `true` | Enable/disable document flow banner & transitions (`false` to disable) |
| `VITE_FEATURE_PICKER_SEARCH` | `true` | Enable/disable picker search input (`false` to disable) |
| `VITE_FEATURE_MENU_TREE` | `true` | Prefer `/v1/menu/tree` with automatic fallback to `/v1/menu` |
| `VITE_MENU_SHOW_UNSUPPORTED` | `false` | Allow toggling visibility of unsupported menu entries in the sidebar |

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR and API proxy |
| `npm run build` | Run `type-check` and production Vite build in parallel |
| `npm run build-only` | Run production Vite build (`dist/`) |
| `npm run preview` | Preview the production build locally |
| `npm run type-check` | Type-check Vue & TypeScript files via `vue-tsc --build` |
| `npm run lint` | Run Oxlint and ESLint (`--fix`) |
| `npm run format` | Format `src/` with Prettier |
| `npm run test:unit` | Run Vitest in watch mode (use `npx vitest run` for a single CI run) |
| `npm run test:e2e` | Run Playwright end-to-end tests |

---

## Routes

| Path | Screen | Access |
| --- | --- | --- |
| `/login` | Sign-in page | Public |
| `/` | Home / Menu view | Authenticated |
| `/b/:hdrId` | Metadata Browser (table/cards, filters, search, delete) | Authenticated |
| `/g/:hdrId` | Standalone read-only Grid viewer (supports `?parentId=`) | Authenticated |
| `/f/:hdrId/new` | Create new Form record | Authenticated |
| `/f/:hdrId/:recordId` | View / edit existing Form record with Document Flow | Authenticated |
| `/admin` | Admin Diagnostics (DB health, metrics, cache refresh, linter) | Admin role |

---

## Project Structure

```text
.
├── e2e/                     # Playwright end-to-end specs
├── public/
│   ├── favicon.svg          # Custom SVG browser tab icon
│   └── mockServiceWorker.js # MSW worker script
├── src/
│   ├── __tests__/           # Vitest unit & component test suites
│   ├── api/
│   │   ├── adapters/        # Metadata, row, record, and display value adapters
│   │   ├── endpoints/       # Typed API endpoint callers
│   │   ├── schemas/         # Zod v4 response validation schemas
│   │   ├── client.ts        # Axios instance, auth refresh, error normalization
│   │   └── queryClient.ts   # Shared TanStack Query client configuration
│   ├── components/          # Shared UI primitives, form fields, and Sidebar
│   ├── composables/         # Reusable composables (theme, keyboard inset, etc.)
│   ├── config/              # Runtime feature flags
│   ├── features/            # Feature modules (admin, auth, browser, commands, flow, form, grid, menu, picker)
│   ├── layouts/             # AppShell layout (top bar, sidebar rail, mobile drawer)
│   ├── lib/                 # Pure utilities (expr formula engine, payload builder, drafts, HTML sanitizer)
│   ├── mocks/               # MSW browser & handler definitions
│   ├── router/              # Vue Router definitions & auth/admin guards
│   └── stores/              # Pinia stores (auth, ui)
├── index.html               # HTML entry with pre-paint theme initialization
├── vite.config.ts           # Vite & dev proxy config
└── vitest.config.ts         # Vitest + jsdom config
```

---

## Engineering Conventions

- **100% Metadata-Driven**: Never hardcode screen IDs, field names, or column names in UI components.
- **Boundary Validation**: All API payloads are validated with Zod schemas at the endpoint layer.
- **Exact Financial Math**: All numeric/money calculations use `decimal.js` (never raw JS floating-point arithmetic).
- **Local-Time Dates**: Date-only values (`YYYY-MM-DD`) are parsed and formatted with `date-fns` in local time without UTC shift.
- **XSS Safety**: `vue/no-v-html` is enforced as an ESLint error; server HTML snippets are sanitized through DOMPurify (`SafeHtml.vue`).
- **Server as Source of Truth**: After every save or flow transition, local form state is replaced completely with the server response.
- **Mobile-First UX**: Responsive down to `360px` with `44px` minimum touch targets.

---

## Testing

### Unit & Component Tests (Vitest)

```sh
npx vitest run
```

### End-to-End Tests (Playwright)

```sh
# One-time browser installation
npx playwright install chromium

# Run E2E suite on Chromium
npm run test:e2e -- --project=chromium
```

### Full Pre-Commit Check

```sh
npm run lint && npm run type-check && npx vitest run && npm run build-only
```
