# 09. Roadmap, backend requests and decisions

## Build order

Each phase ends with a milestone that can be demonstrated. Work solo takes about 8 to 10 weeks to a pilot; the phases can overlap once the foundation exists.

### Phase 0: Scaffold (2 to 3 days)

- Project from `docs/02`: Vite, Vue 3, TypeScript, Tailwind v4, ESLint (with the `no-v-html` rule), Vitest, Playwright, Prettier, CI scripts.
- Fixtures copied from the backend golden files into `src/mocks/fixtures/`, Zod schemas for each, and the MSW handlers.
- Feature flags module.
- **Milestone:** `npm run dev` with `VITE_USE_MOCKS=true` serves the mock API; all fixtures pass their schemas.

### Phase 1: Foundation (about 1 week)

- API client with the 401 refresh queue, `ApiError`, error mapping, token store (`docs/03`).
- Login screen, auth store, route guards, logout.
- App shell (phone sheet menu, tablet rail, desktop sidebar), UI kit (`Button`, `BottomSheet`, `Dialog`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`, `Badge`, `SafeHtml`), `sanitize` and `parseFlowState`.
- **Milestone:** log in against the mock and the real backend, see the shell, and the session survives a reload.

### Phase 2: Menu and browser (about 1.5 weeks)

- Menu tree with search and recents.
- Browser meta, filter bar and date-range chip, rows with infinite scroll, cards and table mode, search and sort, empty and error states, Add button rules.
- **Milestone (`docs/05` acceptance):** the sales order list works on a phone and matches the old app for the same dates.

### Phase 3: Forms and grids, new documents (about 3 weeks)

- Form store, widget registry, tabs and inline layout, label sanitizing.
- Pickers (needs `GET /v1/pickers/{hdrId}/rows`; verify early, see the requests below).
- Formula evaluator and recompute order, estimate hints.
- Grid editor (cards plus RowSheet on phone, table on larger screens).
- Payload builder, save with idempotency, server-response replace, error mapping, drafts.
- **Milestone (`docs/06` acceptance):** create a sales order with grid lines on a phone; the stored data matches what the backend returned.

### Phase 4: Existing documents (about 1 week, blocked on the backend)

- Open (`GET` record) and update (`PUT`) with grid add, change, remove; read-only mode.
- Flag `editExisting` on after verification.
- **Milestone:** open, edit and re-save a document; the document's grid rows change as expected.

### Phase 5: Commands and flow (about 1.5 weeks, blocked on the backend)

- Command bar and the run flow, flow banner and history, transitions when enabled (`docs/07`).
- **Milestone:** commands run with confirmation; the flow banner and editability follow the server.

### Phase 6: Pilot and hardening (about 1.5 weeks)

- PWA install, update prompt, error boundaries, virtualization for long lists and grids, accessibility pass, Lighthouse, real-device tests, a few real users.
- **Milestone:** the pilot users complete real work on their phones.

### Phase 7: Expansion (ongoing)

Standalone grids, reports (when a backend endpoint exists), more screens by real usage, language and theme options.

## What is blocked on the backend

The app can start all phases with the mock API, but these need real responses before their flags go on.

| Need | Used by | State |
|---|---|---|
| `GET /v1/forms/{hdrId}/records/{recordId}` (open) | Phase 4 | not seen |
| `PUT /v1/forms/{hdrId}/records/{recordId}` with grid add, change, delete | Phase 4 | not seen |
| `GET /v1/pickers/{hdrId}/rows` (customer and item pickers) | Phase 3 | not seen |
| `GET /v1/forms/{hdrId}/fields/{name}/options` (combo fields) | Phase 3 (if a form uses combos) | not seen |
| Paging beyond page 1 (cursor), search and sort on browser rows | Phase 2 | not seen |
| Real error responses (403, 409, 422) | Phase 1 and 3 | not seen |
| `POST /v1/auth/login`, `refresh`, `logout`, `GET /v1/me` real responses | Phase 1 | documented only |
| `POST /v1/screens/{hdrId}/commands/{cmdId}/run` | Phase 5 | not seen |
| Flow `GET` and `POST` endpoints | Phase 5 | not seen |

## Backend requests

Write new requests here and continue with the documented workaround. Do not change the backend contract in the front-end code.

| # | Request | Why | Workaround until fixed |
|---|---|---|---|
| B1 | The saved record (read, create, update) should include picker display columns such as `cust_no` | After opening an existing document the customer text cannot be shown | Show the hidden id and an empty display; for new documents the pick already carries the text |
| B2 | `hidden` must always be a boolean (currently `""` on layout rows) | Type consistency | Treat only `true` as hidden |
| B3 | Real samples for the endpoints in the table above | Remove synthetic fixtures | Synthetic fixtures behind flags |
| B4 | CORS or a reverse proxy so the app origin can call `/v1` | Login from the deployed app | Vite dev proxy in development |
| B5 | Report endpoint (render or return a link for `openReport`) | Print SO and similar commands | "Reports are not available yet" |
| B6 | Form-level id fields typed `integer` instead of `number` (optional) | Cleaner types | Use `idField` and `isId` |
| B7 | Delete enabled with a documented response | Delete buttons | Not built |
| B8 | A shape for the filter "default" of types other than date | Future filters | Pass through |

## Decisions needed from the owner

| # | Decision | Default until decided |
|---|---|---|
| D1 | Target devices for the pilot (phone models, tablets, desktop browsers) | Mobile Chrome and Safari latest, desktop Chrome |
| D2 | Where the app is hosted and its URL (same domain as the API or not) | Same domain through a reverse proxy |
| D3 | UI language | English (data stays as is). Put UI text in one place so translation is possible later |
| D4 | Date and number formats | Dates `dd-MM-yyyy`, numbers en-US (`55,000.00`), as the old app |
| D5 | Brand colors, logo, app name for the manifest | Neutral theme tokens |
| D6 | Whether the app is installable (PWA) in the pilot | Yes, after Phase 6 |
| D7 | Who may see the "request id" detail in error messages | Everyone (it contains no personal data) |

## Risks

- **Formula functions not defined** (`MULTIDISC`, `VATPERCENT`): formulas using them show the server value. Needs a definition from the owner.
- **Totals are estimates** while editing: the server recalculates on the next flow step. The UI says so.
- **Refresh token in `localStorage`**: some XSS exposure. Mitigate with a strict CSP, no `v-html`, a sanitizer, and few dependencies. Re-evaluate if the app is wrapped in a native shell.
- **Large grids** on weak phones: use virtualization and keep the row editor in a sheet.
- **Config HTML** (captions, labels, `flow_state`): always parsed or sanitized, never rendered directly.
- **Unverified endpoints**: the flags prevent shipping behavior nobody has seen working.

## Done when (pilot)

- Phases 0 to 3 are complete and Phase 4 is done or consciously deferred.
- The sales order list and new-order flow work on real phones with real users.
- Tests, lint, typecheck and the Lighthouse budgets pass in CI.
- Every flag that is on has a real fixture and a staging check recorded in `docs/08`.
