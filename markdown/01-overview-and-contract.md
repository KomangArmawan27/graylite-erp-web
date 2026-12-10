# 01. Overview and API contract

Tags used in these docs: **[verified]** seen in a real response from the running API, **[documented]** specified by the backend docs but not yet seen in a real response, **[unknown]** not known.

## The app in one paragraph

The user logs in, sees a menu, opens a **browser** (a list of documents with date filters), taps a row to open a **form** (the document header with tabs, pickers and an embedded **grid** of line items), edits, and saves. Everything about each screen (columns, filters, fields, widgets, buttons, permissions) is configuration returned by the API.

## Routes

| Route | Screen |
|---|---|
| `/login` | Login |
| `/` | Home: the menu |
| `/b/:hdrId` | Browser (list) |
| `/f/:hdrId/new` | New record in form `hdrId` |
| `/f/:hdrId/:recordId` | Existing record |
| `*` | Not found |

`hdrId` is the integer id of a screen. All API paths use it.

## Endpoints we use

Base path `/v1`. All except login need `Authorization: Bearer <accessToken>`.

| Method and path | Status | Used by |
|---|---|---|
| `POST /v1/auth/login` | [documented] | login |
| `POST /v1/auth/refresh` | [documented] | token refresh |
| `POST /v1/auth/logout` | [documented] | logout |
| `GET /v1/me` | [documented] | session check |
| `GET /v1/menu` | **[verified]** | home |
| `GET /v1/meta/browser/{hdrId}` | **[verified]** | browser |
| `GET /v1/browsers/{hdrId}/rows` | **[verified]** (first page only) | browser |
| `GET /v1/meta/form/{hdrId}` | **[verified]** | form |
| `GET /v1/forms/{hdrId}/new` | **[verified]** | new record |
| `POST /v1/forms/{hdrId}/records` | **[verified]** (create with one grid row, replay) | save new |
| `GET /v1/forms/{hdrId}/records/{recordId}` | [documented] | open record |
| `PUT /v1/forms/{hdrId}/records/{recordId}` | [documented] | save existing |
| `GET /v1/meta/grid/{hdrId}` | **[verified]** | standalone grids (later) |
| `GET /v1/meta/picker/{hdrId}` | **[verified]** | picker |
| `GET /v1/pickers/{hdrId}/rows` | [documented] | picker search |
| `GET /v1/forms/{hdrId}/fields/{name}/options` | [documented] | combo fields |
| `GET /v1/grids/{hdrId}/rows` | [documented] | standalone grids (later) |
| `POST /v1/screens/{hdrId}/commands/{cmdId}/run` | [documented] | commands (flag) |
| `GET /v1/forms/{hdrId}/records/{recordId}/flow`, `POST .../flow/transitions` | [documented] | flow (flag) |
| `DELETE /v1/forms/{hdrId}/records/{recordId}` | disabled on the server by default | not built |

Build documented-only features behind flags and against the mock API (`docs/07`, `docs/09`).

## Conventions

- **Meta properties are camelCase** (`schemaVersion`, `detailHdrId`). **Row and field data use database column names verbatim** (`doc_id`, `trans_qty`). Never rename data keys.
- Errors use one envelope (`docs/03`). Switch on `error.code`, not on the HTTP status text.
- Paged lists return `{ items, pageSize, hasMore, nextCursor }` and take `pageSize`, `cursor`, `q`, `sort`.

## Real response shapes [verified]

### Menu

```json
{ "count": 118,
  "items": [ { "hdrId": 128, "code": "Browser.Sales.Order", "caption": "Sales Order",
               "type": "browser", "module": "Sales", "group": null, "detailHdrId": 129 } ] }
```

Sorted by module, then group (nulls first), then caption. Many captions repeat across groups: show the group as a subtitle. `detailHdrId` is `null` for read-only listings: no Add button and no row navigation for those.

### Browser meta

```json
{ "hdrId": 128, "caption": "Sales Order", "schemaVersion": "7f02a18c",
  "rowKey": "doc_id", "dateColumn": "doc_date", "detailHdrId": 129,
  "canAdd": true, "canRemove": true,
  "columns": [ { "name": "doc_date", "caption": "SO Date", "widget": "text", "type": "date", "hidden": false, "scale": 0, "width": 75 } ],
  "filters": [ { "name": "ADate", "label": "Date From", "type": "date", "default": "2025-11-09", "required": true, "hidden": false } ],
  "layout": { "title": "doc_no", "date": "doc_date", "subtitle": "cust_desc",
              "badge": ["flow_state"], "metrics": ["doc_grandtotal"], "details": ["doc_extern"] },
  "commands": [] }
```

### Browser rows

```json
{ "items": [ { "doc_id": 225, "doc_no": "", "doc_date": "2026-03-29", "doc_total": "840000.0000",
               "cust_desc": "<--- Initial --->", "flow_state": "<div style='color:red'>New Entry</div>" } ],
  "pageSize": 50, "hasMore": false, "nextCursor": null }
```

### Form meta (shape)

`{ hdrId, caption, schemaVersion, idField, titleFields, docHeader, canSave, journalView, tabs[], variables[], grids{ "<gridHdrId>": {...} }, commands[] }`

- `tabs[].fields[]`: `{ name, caption, widget, type, dataType, readonly, hidden, update, inlineWithPrevious, isId?, pickerCode?, pickerHdrId?, gridCode?, gridHdrId?, saveWithForm?, expression?, text? }`
- `widget` values seen: `text`, `textarea`, `date`, `number`, `integer`, `picker`, `formula`, `label`, `grid`.
- `variables[]`: `{ name, kind: "aggregate", gridHdrId, aggregate: "sum", column }` or `{ name, kind: "field", from }`.
- `grids["132"]`: `{ hdrId, caption, rowKey, parentField, rowNumberField, canAddRemove, saveWithForm, columns[], variables[] }`. Grid columns have `widget`, `type`, `hidden`, `readonly`, `update`, `scale`, `width`, and `pickerHdrId` or `expression` where relevant.

### New record and create

`GET /v1/forms/{hdrId}/new` returns `{ "header": { "doc_date": "2026-11-04", "cust_id": 1 }, "grids": { "132": { "rows": [] } }, "schemaVersion": "..." }`.

`POST /v1/forms/{hdrId}/records` takes `{ schemaVersion, header: {...}, grids: { "132": { rows: [...] } } }` with an optional `Idempotency-Key` header, and returns the **full saved record** in the same `{ header, grids, schemaVersion }` shape. A replay of the same key returns the same data with the response header `Idempotent-Replay: true`.

## Data rules learned from the real responses

These are the traps in the real data. Each has a test (`docs/08`).

1. **Decimals are strings** with the database's scale (`"55000.0000"`, `"550000.00000000"`). Integers are JSON numbers. Display with the column's `scale` and en-US grouping (`55,000.00`, as the old app). Keep the original string when sending back.
2. **`hidden` can be `""`** on layout rows (label, grid) until the backend fixes it. Treat **only `true`** as hidden.
3. **`flow_state` is HTML**: `<div style='color:red'>New Entry</div>`. Parse to `{ text, color }` with an allowlist of colors; never render the HTML (`docs/04`).
4. **Label fields** have a `text` property with HTML (`<b>Format date:</b> dd-mm-yyyy`). Sanitize with DOMPurify, allow only simple formatting tags.
5. **`doc_no` is empty on a new document** (the number appears when the document moves to the next flow step). Show "New entry #<id>" as the title.
6. **Totals are provisional.** `doc_total` and `doc_grandtotal` of a document still being edited can differ from the sum of its lines: the server recalculates them on the next flow step. Label them as estimates while editing.
7. **Grid and rows have extra columns** that are not in `columns` (`docflow_seq`, `cust_id`, ...). Keep them in the data, do not show them.
8. **Display fields are not saved.** A picker field such as `cust_no` has `update: false`; the hidden `cust_id` (`update: true`) is what is saved. A picker choice copies every returned column into the field with the **same name** (`docs/06`).
9. **`schemaVersion`** identifies the config the form was built from. Send it back on every save. A `409 schema_stale` means reload the form's meta and ask the user to review.
10. **Form-level id fields** may be typed `number` (not `integer`) in meta. They are plain integers in the data. Use `isId` and `idField` to find the record id.
11. **Defaults** come from `/new` only (form meta has no `defaults`). Filter defaults in browser meta are ISO dates already; if one is not an ISO date, evaluate it with the helper library (`docs/03`) as a fallback.
12. **Time zone.** The backend uses the business time zone for defaults. Show dates as `dd-MM-yyyy` and send ISO `yyyy-MM-dd`.

## Not available yet [documented or unknown]

Opening and updating existing records, picker rows, combo options, commands, flow, paging beyond the first page, real error responses, and delete. The list of what waits on the backend is in `docs/09`.
