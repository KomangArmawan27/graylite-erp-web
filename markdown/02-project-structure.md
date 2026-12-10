# 02. Project structure and tooling

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Vue 3 (`<script setup lang="ts">`), TypeScript strict, Vite | |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) | Mobile-first utilities, dark mode through `prefers-color-scheme` |
| Routing | Vue Router, lazy-loaded routes | |
| Client state | Pinia | auth, UI, the form being edited |
| Server state | TanStack Query for Vue | meta, rows (`useInfiniteQuery` for cursors) |
| HTTP | axios | one instance, one refresh queue |
| Validation | Zod | every response is parsed |
| Decimals | decimal.js | all money and quantities |
| Dates | date-fns | local time only |
| Formulas | jsep (parser) plus our own evaluator | never `eval` |
| HTML safety | DOMPurify | sanitizer in `src/lib/html` |
| UI primitives | Headless UI for Vue, lucide-vue-next | dialogs, tabs, combobox, icons |
| PWA | vite-plugin-pwa | later (`docs/04`) |
| Tests | Vitest, @vue/test-utils, MSW, Playwright, axe | `docs/08` |
| Quality | ESLint (with `vue/no-v-html` as error), Prettier, vue-tsc | |

Pin versions when you install and commit the lockfile.

## Folder layout

```
erp-web/
├── AGENTS.md
├── README.md
├── .env.example
├── index.html
├── vite.config.ts
├── tsconfig.json
├── eslint.config.js
├── playwright.config.ts
├── docs/
├── public/                      # icons, manifest (later)
├── src/
│   ├── main.ts
│   ├── App.vue
│   ├── router.ts
│   ├── styles.css               # @import "tailwindcss"; theme tokens
│   ├── config/
│   │   └── features.ts          # feature flags read from env (docs/07)
│   ├── api/
│   │   ├── client.ts            # axios instance, interceptors, refresh queue
│   │   ├── errors.ts            # ApiError and code mapping
│   │   ├── endpoints/           # menu.ts, browser.ts, form.ts, grid.ts, picker.ts, commands.ts, flow.ts, auth.ts
│   │   ├── schemas/             # Zod schemas, one file per endpoint family
│   │   └── adapters/            # raw -> app model (docs/03)
│   ├── stores/                  # auth.ts, ui.ts
│   ├── features/
│   │   ├── auth/
│   │   ├── menu/
│   │   ├── browser/
│   │   ├── form/                # FormView, FieldRenderer, store, payload, formulas
│   │   ├── grid/                # GridEditor, RowSheet
│   │   ├── picker/              # PickerSheet
│   │   ├── commands/
│   │   └── flow/
│   ├── components/
│   │   ├── ui/                  # Button, BottomSheet, Dialog, Toast, Skeleton, EmptyState, ErrorState
│   │   └── fields/              # TextField, NumberField, DateField, SelectField, CheckboxField, ...
│   ├── composables/             # useInfiniteRows, useResponsive, useDebouncedRef, useKeyboardInset
│   ├── layouts/
│   │   └── AppShell.vue
│   ├── lib/
│   │   ├── expr/                # helper functions + safe evaluator (docs/06)
│   │   ├── format/              # money, number, date formatting
│   │   ├── html/                # sanitize(), parseFlowState()
│   │   └── payload/             # save payload builders
│   └── mocks/
│       ├── handlers.ts          # MSW handlers
│       └── fixtures/            # real response JSON (docs/08)
└── tests/
    ├── unit/
    ├── component/
    └── e2e/
```

Dependency rules:

1. `features/*` may import from `components`, `composables`, `lib`, `api`, `stores`. A feature does not import another feature's internals; share through `components` or `lib`.
2. `components/ui` knows nothing about the API or features.
3. Only `api/endpoints` calls the HTTP client, and only `api/adapters` shapes data for the app.
4. `lib/*` is plain TypeScript with no Vue imports where possible, so it is easy to test.

## Environment

`.env.example`:

```
# Where the dev server proxies /v1 (the backend)
VITE_DEV_API_TARGET=http://127.0.0.1:8000
# API base used by the browser. Keep "/v1" and use a proxy (dev) or reverse proxy (prod), so no CORS is needed.
VITE_API_BASE=/v1

# Feature flags (docs/07, docs/09). Off by default.
VITE_FEATURE_EDIT_EXISTING=false
VITE_FEATURE_COMMANDS=false
VITE_FEATURE_FLOW=false
VITE_FEATURE_PICKER_SEARCH=true

# Use mock API (MSW) in dev
VITE_USE_MOCKS=false
```

`vite.config.ts` proxy for development:

```ts
server: { proxy: { '/v1': { target: process.env.VITE_DEV_API_TARGET ?? 'http://127.0.0.1:8000', changeOrigin: true } } }
```

If the app is ever served from a different origin than the API, the **backend must allow that origin (CORS)**. Ask for it in `docs/09` before building a workaround.

## Tailwind

`src/styles.css`:

```css
@import "tailwindcss";

@theme {
  --font-sans: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  --color-brand-600: #0f6e8c;      /* adjust with the owner's brand */
  --color-brand-50: #e6f3f7;
}

:root { color-scheme: light dark; }
```

Define colors as theme tokens, use `dark:` variants (they follow the device setting), and keep one place for the palette.

## Scripts (`package.json`)

`dev`, `build`, `preview`, `test`, `test:watch`, `e2e`, `lint`, `format`, `typecheck` (`vue-tsc --noEmit`). The CI order is `lint`, `typecheck`, `test`, `build`, `e2e`.

## ESLint rules that matter

- `vue/no-v-html`: **error**. The one allowed exception is the `SafeHtml` component in `components/ui`, which accepts only output of `sanitize()`.
- `no-restricted-syntax` / custom rule against `parseFloat`, `Number(` and `toISOString(` in `src/features` and `src/lib` (use the helpers in `lib/format`).
- `@typescript-eslint/no-explicit-any`: error.
- `no-console`: warn (use a small logger that never prints tokens).
