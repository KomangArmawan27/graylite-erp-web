# 03. API client, errors and adapters

Everything that talks to the backend lives in `src/api`. Components and stores never use axios directly and never read raw responses.

## Layers

```
endpoint function  ->  axios client  ->  Zod parse  ->  adapter  ->  app model  ->  TanStack Query  ->  component
```

- **`api/endpoints/*.ts`**: one function per API call, typed input and output. They call the client and parse with a Zod schema.
- **`api/schemas/*.ts`**: Zod schemas for the real shapes in `docs/01`. Schemas are **lenient on extras** (`.passthrough()`) because rows and headers carry unconfigured columns, and **strict on what we depend on**.
- **`api/adapters/*.ts`**: pure functions turning parsed responses into app models (normalized types, coerced booleans, resolved references). The adapters are where backend quirks are absorbed, so a backend change touches one place.

If a response fails Zod parsing: log a warning with the endpoint and path of the problem (never the data), show a generic error state, and do not crash the app.

## HTTP client (`api/client.ts`)

- One axios instance with `baseURL = import.meta.env.VITE_API_BASE` and a timeout of 30 seconds.
- **Request interceptor:** add `Authorization: Bearer <accessToken>` from the auth store; add `Idempotency-Key` only where an endpoint asks for it.
- **Response interceptor** for `401`:
  1. If the request was not already retried and a refresh token exists, call `POST /v1/auth/refresh` **once** (single-flight: concurrent 401s wait for the same refresh promise).
  2. On success, store the new tokens and retry the original request once.
  3. On failure (or no refresh token), clear the session and route to `/login` with a message.
- Never retry non-idempotent requests (`POST`, `PUT`, `DELETE`) automatically, except after a token refresh when the first attempt was rejected with 401 (the server did not process it).
- Read `X-Request-Id` from every response and attach it to `ApiError` so support can find the request.
- **HTTP caching** (ETag, `304`) is handled by the browser. Do not implement it by hand and do not cache authenticated GET responses in a service worker.

### Token storage (`stores/auth.ts` and a small `tokenStore` module)

- The **access token lives in memory only**.
- The **refresh token** must survive a reload for an installed web app, so it is stored in `localStorage` through the single `tokenStore` module (so it can be swapped for secure storage if the app is wrapped later).
- This accepts some XSS exposure. Reduce it: forbid `v-html`, sanitize all HTML, set a strict Content-Security-Policy at the host, and keep dependencies minimal.
- On logout: call `POST /v1/auth/logout`, wipe both tokens, clear the Query cache and all drafts of that user.
- Session data (`user.id`, `login`, `name`, `roles`, `ccId`, `divId`, `wareId`) comes from the login response. The request and response shape of `refresh` is **[documented]**, not verified: keep the call in one function so it is easy to adjust.

## Errors (`api/errors.ts`)

All backend errors use this envelope:

```json
{ "error": { "code": "validation_failed", "message": "Invalid payload", "requestId": "c1f2a9e07b3d4e55",
             "details": [ { "path": "grids.132.rows[2].trans_qty", "field": "trans_qty", "code": "type_mismatch", "problem": "must be a number" } ] } }
```

`ApiError` fields: `status`, `code`, `message`, `requestId`, `details[]`. Network failures (no response) become `ApiError` with `code: "network_error"`; timeouts `code: "timeout"`.

### What the UI does for each code

| `code` | Behavior |
|---|---|
| `unauthorized` | Handled by the client (refresh, then login) |
| `forbidden` | Show "You do not have access". Hide the action that caused it. If `details[0].code` is `writes_disabled` show "Saving is turned off on this server" |
| `not_found` | Not-found state on the screen |
| `wrong_screen_type` | Programming error: show a generic error and log |
| `validation_failed`, `invalid_filter`, `invalid_sort` | Map `details[]` to fields (`docs/06`); other cases a toast |
| `invalid_cursor` | Reset to the first page silently |
| `schema_stale` | Reload form meta and record, keep the user's edits, ask them to review (`docs/06`) |
| `conflict` | Show the message. Special `details[0].code`: `key_reused`, `in_progress` (wait and retry once), `stale_state` |
| `rule_violation` | Show the message in a dialog (it is written for users by the database) |
| `result_too_large` | Ask the user to narrow the filters |
| `config_error` | "This screen is unavailable." Include the request id in a copyable detail line |
| `db_unavailable` | Banner with Retry (honor `Retry-After`) |
| `query_timeout` | "Taking too long. Narrow the filters and try again." |
| `not_implemented` | "This action is not available yet." |
| `internal_error`, others | Generic message with the request id |

Messages may change. Switch only on `code`.

## Zod and adapter rules

### Normalized types

All column types become one of: `text`, `integer`, `number`, `money`, `date`, `datetime`, `boolean`, `image`, `document`. Unknown values become `text` with a warning.

### Cell values (`adapters/value.ts`)

```ts
type Cell = string | number | boolean | null
function toDisplay(value: Cell, type: ColumnType, scale: number): string
function toDecimal(value: Cell): Decimal | null   // money/number only
```

- `integer`: number as is.
- `number` and `money`: `new Decimal(string)`; display with `toFixed(scale)` and en-US grouping. Never convert to a JS float.
- `date`: parse `yyyy-MM-dd` as a local date; display `dd-MM-yyyy`.
- `datetime`: parse `yyyy-MM-ddTHH:mm:ss` as local time; display `dd-MM-yyyy HH:mm`.
- `boolean`: true/false.
- `null` shows an empty value.

### Browser meta adapter

- Sort `columns` as given (already ordered). Build `visibleColumns` (`hidden !== true`).
- **Filters:** keep `name`, `label`, `type`, `required`, `hidden`. For `default`: if it matches `^\d{4}-\d{2}-\d{2}` use it. Otherwise evaluate it with the helper library (`lib/expr`: `TODAY`, `NOW`, `DATEADD`, `FDOM`, `EDOM`) as a fallback for an older backend. If that fails, `null`.
- `layout`: if missing or the named columns do not exist, compute the fallback layout (`docs/05`).

### Form meta adapter

- Coerce booleans: `hidden`, `readonly`, `update`, `inlineWithPrevious` are true only when the value is exactly `true` (so `""` is false).
- Build a field map by `name` (case-insensitive) and a list of ordered tabs. Layout rows (`label`, `grid`, and rows without a `name`) stay in order.
- Mark `isId`, and collect `updatableFields` (`update === true && name`).
- Build `variables` (`docs/06`), `formulaFields` (`widget === "formula"` with `expression`), and `gridsByHdrId`.
- Normalize grid columns the same way. A column with an `expression` and no `pickerHdrId` is a formula.

### Rows adapter

Keep every key of every row (including unconfigured columns). Add `__key` = the row's `rowKey` value. Do not convert values in place; conversion happens when displaying or computing.

### Record adapter (form read, create, update responses)

`{ header, grids: { [gridHdrId]: { rows } }, schemaVersion }`. Give every grid row a client key (`__cid`) for list rendering (the server id `rowKey` for existing rows, a generated id for new ones).

## TanStack Query conventions

| Data | Key | Options |
|---|---|---|
| Menu | `['menu']` | `staleTime` 5 minutes |
| Meta (browser, form, grid, picker) | `['meta', kind, hdrId]` | `staleTime` 5 minutes. A `schema_stale` error invalidates the form's meta |
| Browser rows | `['rows', hdrId, filters, q, sort]` | `useInfiniteQuery`, `getNextPageParam` from `nextCursor`, `staleTime` 0 |
| Record | `['record', hdrId, recordId]` | `staleTime` 0, refetch on focus off (a user may be editing) |
| Picker rows | `['picker', hdrId, q]` | `useInfiniteQuery`, `staleTime` 30 seconds |

- `retry`: 1 for GET, 0 for mutations. Do not retry on `4xx`.
- On any `invalid_cursor` error, remove the query and refetch from page 1.
- On logout, `queryClient.clear()`.

## Saving requests

- Generate an `Idempotency-Key` (UUID v4) when the user presses Save. **Reuse the same key** if the request is retried for the same payload (timeout, network error). Generate a new key when the payload changes.
- Disable the Save button while a request is pending.
- Show the result of the server: replace the form state with the response record (`docs/06`).

## Logging

A tiny `logger` that prints in development only, never logs tokens, passwords, or request/response bodies, and includes `requestId` when present.
