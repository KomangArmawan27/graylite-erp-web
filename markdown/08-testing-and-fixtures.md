# 08. Testing, fixtures and definition of done

## Principles

1. **Real data first.** The fixtures are real API responses (the golden files from the backend run). Tests built on them catch the quirks that invented data would hide.
2. **Contract tests guard the boundary.** Every fixture must pass its Zod schema. If a fixture fails after a backend change, that is the early warning.
3. **Test behavior, not implementation.** Components are tested through what the user sees and does.
4. **Small, fast tests at the bottom, few e2e at the top.**

## Fixtures (`src/mocks/fixtures/`)

Copy the files from the backend's `tests/golden/run2/` (or the real responses saved from staging). Do not edit them by hand; add new files for variants.

| File | Endpoint | Notes |
|---|---|---|
| `menu.json` | `GET /v1/menu` | 118 items |
| `browser_meta_128.json` | `GET /v1/meta/browser/128` | typed columns, filters with ISO defaults |
| `browser_rows_128.json` | `GET /v1/browsers/128/rows` | decimals as strings, HTML `flow_state`, empty `doc_no` |
| `form_meta_129.json` | `GET /v1/meta/form/129` | `hidden: ""` on layout rows, aggregate variables, embedded grid |
| `form_new_129.json` | `GET /v1/forms/129/new` | |
| `grid_meta_132.json` | `GET /v1/meta/grid/132` | |
| `picker_meta_803.json` | `GET /v1/meta/picker/803` | |
| `create_129.json`, `replay_129.json` | `POST /v1/forms/129/records` | full record |

Hand-made fixtures (clearly named `synthetic_*`) are allowed only for documented-but-unverified endpoints (record read, update, picker rows, combo options, command run, flow, errors). Mark each with a `_comment` field: "synthetic, replace with a real response". Keep them minimal and faithful to the documented shapes.

Fixtures to add for error handling (synthetic until real ones exist):
`error_validation_failed.json` (a grid path error), `error_schema_stale.json`, `error_forbidden_writes_disabled.json`, `error_conflict_key_reused.json`, `error_invalid_cursor.json`, `error_config_error.json`.

## Mock API (MSW)

`src/mocks/handlers.ts` serves the fixtures at `/v1/...`:

- It enforces the same rules as the real API where the app depends on them: required filters (`422 invalid_filter`), `wrong_screen_type`, the `Idempotency-Key` replay (second request with the same key returns the same body with `Idempotent-Replay: true`), and `schemaVersion` mismatch (`409 schema_stale`).
- It supports paging with a cursor (slices a larger synthetic list).
- It can be switched into failure modes per test (`server.use(...)`): 401 then refresh, 500, timeout, network error, `db_unavailable`.
- `VITE_USE_MOCKS=true` runs it in the browser for development and e2e.

## Unit tests (Vitest)

Cover these modules thoroughly (they hold most of the risk):

| Area | Cases |
|---|---|
| Value formatting | `"550000.00000000"` with scale 2 gives `550,000.00`; `"0E-17"` style and `"0.00000000000000000"` strings; null; negative; large values; en-US grouping; no float rounding (`0.1 + 0.2` cases through Decimal) |
| Date handling | A local date near midnight and in different time zones (set `TZ` in tests) never shifts a day; `dd-MM-yyyy` display; ISO output |
| `parseFlowState` and `sanitize` | `<div style='color:red'>New Entry</div>`; plain `Void`; `<img onerror=...>`; `<script>`; `style="background:url(...)"`; entities; nested tags; very long input |
| Adapters | `hidden: ""` becomes false; filter default ISO used as is; filter default expression evaluated; unknown column type becomes text; layout fallback when `layout` is missing or points to missing columns; extra row columns kept |
| Menu tree | grouping, null group, duplicate captions, unknown type, search |
| Formula evaluator | arithmetic with Decimal; ternary; `ISNA`; `DATEADD`, `FDOM`, `EDOM`; division by zero gives null; unknown function marks the formula unsupported; hostile input (`constructor`, `__proto__`, `process`, template strings) is rejected; no `eval` anywhere (a lint test) |
| Recompute order | row formula, grid sum, form variable, form formula; case-insensitive names (`docQty` and `docqty`); empty rows |
| Pick copy | same-name copy including hidden fields; unknown columns ignored; clearing a pick |
| Payload builder | only `update: true` fields; formula exception; readonly non-formula omitted; display fields omitted; new rows without `rowKey`; `deleted` ids; decimals as strings; dates ISO; parent field and row number never sent; golden create payload equals the expected one |
| Error mapping | each `code` in `docs/03` maps to the expected behavior; `details[].path` maps to store paths (`grids.132.rows[2].trans_qty`) |
| API client | 401 triggers one refresh for concurrent requests; refresh failure logs out; mutations are not retried; request id captured |
| Drafts | save, restore, discard; schemaVersion mismatch discards |
| Feature flags | both states of each flag |

## Component tests (Vue Test Utils)

- `BrowserCard`: all slots, empty title fallback, badge from HTML, money formatting, collapsed details.
- `FilterBar` and `DateRangeChip`: default values, required validation, apply and refetch.
- `FormView`: renders from `form_meta_129.json` (tabs, inline pairs, hidden kept, label sanitized, formula read-only).
- `GridEditor`: add, edit through RowSheet, remove (saved vs new), totals footer, read-only grid.
- `PickerSheet`: search debounce, infinite results, select copies fields.
- `SafeHtml`: never executes markup.
- Every component test runs an **axe** check.

## E2E tests (Playwright)

Run against the mock API by default, and optionally against staging (`E2E_BASE_URL`, with credentials from environment variables, never committed). Projects: Pixel 7 (360-412 px), iPhone 14 (390 px), and desktop Chrome.

| ID | Flow |
|---|---|
| E1 | Login (mock), see the menu, search, open a browser |
| E2 | Browser: filters shown from defaults, rows appear, scroll loads the next page, pull or tap to refresh |
| E3 | Browser without `detailHdrId`: no Add button, rows not tappable |
| E4 | New document: pick a customer, add a grid row, pick an item, quantities update totals, save, the route changes, the saved values show |
| E5 | `validation_failed` on a grid field: the row editor opens on the right field with the message |
| E6 | `schema_stale`: the form reloads, edits are kept, review prompt shown |
| E7 | Token expiry: a 401 triggers one refresh and the original request completes; a failed refresh returns to login |
| E8 | Unsaved changes: leaving asks for confirmation; reload offers the draft |
| E9 | Idempotent save: a timeout then Retry produces one record (mock counts creates) |
| E10 | Offline or network error: friendly message, the form is kept |
| E11 | Flags: with commands and flow off, no UI appears; with them on (mock), they work |

Visual checks: no horizontal page scroll at 360 px on any screen; the bottom Save bar is visible with the keyboard open (emulated).

## Performance and quality budgets

- Initial JavaScript under 250 KB gzipped (check in CI with a size report).
- Lighthouse (mobile) on the home and browser routes: performance at least 80, accessibility at least 95.
- No console errors in e2e runs.

## CI order

`lint`, `typecheck`, `test` (unit and component), `build`, size check, `e2e` (mock), then optionally `e2e` against staging on demand.

## Live checks against the real backend

When the backend adds a verified endpoint, **replace the synthetic fixture** with the real response, rerun the contract tests, then switch the matching flag on in a staging build. Record the date and the backend version in the fixture's `_comment`.

## Definition of done (every task)

- Lint, typecheck and tests pass; new behavior has tests.
- Works at 360 px and 1280 px with loading, empty and error states.
- No `v-html`, no `parseFloat` or `Number()` on money, no `toISOString()` on date-only values, no `eval`.
- Fixtures validate against their Zod schemas.
- Features on unverified endpoints are behind flags.
- Docs updated where the API behaved differently from what `docs/01` says.
