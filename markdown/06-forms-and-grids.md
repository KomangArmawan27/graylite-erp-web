# 06. Forms, pickers, grids, formulas and saving

This is the hardest part of the app. Verified against real responses: form meta, `/new`, grid meta, picker meta, and create (with one grid row) and its replay. **Opening and updating existing records, picker rows and combo options are [documented], not verified** (`docs/09`): build them against the mock API behind flags.

## Routes and loading

- `/f/:hdrId/new`: fetch form meta, then `GET /v1/forms/{hdrId}/new`.
- `/f/:hdrId/:recordId`: fetch form meta, then `GET /v1/forms/{hdrId}/records/{recordId}` (flag `VITE_FEATURE_EDIT_EXISTING`).
- Both give the record shape `{ header, grids: { "<gridHdrId>": { rows } }, schemaVersion }`.
- Page title: the `titleFields` values (for example `doc_no`); if empty, "New entry" for a new record or "Entry #<id>".

## The form store (`features/form/store.ts`)

One store instance per open form (created when the screen opens, destroyed when it closes). It holds:

| State | Meaning |
|---|---|
| `meta` | Adapted form meta |
| `original` | The record as loaded or last saved (for dirty checks and reset) |
| `header` | Current header values, keyed by field name (database column names) |
| `grids[gridHdrId]` | `{ rows: Row[], deleted: id[] }`; each row has a client key `__cid` |
| `variables` | Case-insensitive map of variable name to value (see below) |
| `errors` | Field errors keyed by path (`header.doc_date`, `grids.132.rows[2].trans_qty`) |
| `dirty` | True when header or grids differ from `original` |
| `status` | `loading`, `ready`, `saving` |
| `schemaVersion` | From the loaded record |

Values are stored in their wire form (strings for decimals and dates). Parsing to `Decimal` or `Date` happens in the field components and the formula engine.

## Field rendering

### Layout

- Fields come in meta order, grouped in `tabs`. Tabs scroll horizontally on phones. A form with one tab shows no tab bar.
- A field with `inlineWithPrevious: true` sits on the same row as the previous field (for example a code and its description). On phone, an inline pair stays on one row only if both are short (picker button plus a text), otherwise stack them.
- Hidden fields (`hidden === true`) and the `isId` field are **not rendered**, but remain in the store and in saves where `update` is true.
- `label` rows show their `text` through `sanitize()` in `SafeHtml`; they have no value. A row with an empty `name` and widget `hr` is a divider.
- On tablet and desktop use two columns; the `grid` field and `textarea` span the full width.

### Widget registry (`features/form/widgets.ts`)

Map `widget` to a component. Unknown widgets render the value read-only and log a warning (never crash).

| `widget` | Component |
|---|---|
| `text` | `TextField` |
| `textarea` | `TextAreaField` |
| `integer` | `IntegerField` |
| `number`, `money` | `DecimalField` (uses `scale`) |
| `date` | `DateField` |
| `datetime` | `DateTimeField` |
| `boolean` | `CheckboxField` |
| `picker` | `PickerField` |
| `combobox`, `comboquery`, `xcomboquery` | `SelectField` (options from the endpoint, flag) |
| `formula` | `FormulaField` |
| `grid` | `GridEditor` |
| `label`, `hr` | `LabelText` |

Rules for every field:

- `readonly` fields cannot be edited. A readonly field still shows its value.
- Show the label from `caption`. An empty caption means no label (used for the inline description next to a picker).
- Required marking: the server decides; show server errors on the field. Do not invent required rules.
- Errors come from `store.errors` by the field's path.

## Pickers

A `picker` field (header or grid) has `pickerHdrId`. The field shows the current display value and a button that opens the **PickerSheet**.

### PickerSheet (`features/picker/`)

- Opens as a bottom sheet (full screen on phone). Search box (300 ms debounce, `q`), results from `GET /v1/pickers/{pickerHdrId}/rows` with `useInfiniteQuery`.
- Columns come from `GET /v1/meta/picker/{pickerHdrId}`. Show the first `*_no` or `*_code` column as the title and the first `*_desc` or `*_name` column as the subtitle; skip columns named `*_id` in the display, but keep every column in the data.
- On select, call `applyPick(row)` for the target (the header or the specific grid row).

### Copy by name (`applyPick`)

Every column of the picked row is copied into the field with the **same name** (case-insensitive) of the target, if that field exists in the target. This includes hidden fields (`cust_id`, `item_id`) and display fields (`cust_no`, `item_desc`). Columns that do not exist in the target are ignored.

- Header example: picking a customer fills `cust_id` (hidden, saved), `cust_no`, `cust_name` (display), if present.
- Grid example: picking an item fills `item_id` (hidden, saved), `item_no`, `item_desc`, `item_unit`, and `trans_price` if the grid row has that field.
- After copying, recompute formulas (below).
- If the picker returns no row (cleared), clear the same set of fields that the last pick set.

## Formulas and variables

Formulas keep totals and computed fields up to date as the user types. The server recalculates the official totals later, so these values are **estimates while editing**.

### Variables (`meta.variables` plus grid variables)

| Kind | Meaning |
|---|---|
| `aggregate` | Sum of a column over the rows of a grid: `{ name: "docQty", gridHdrId: 132, aggregate: "sum", column: "trans_qty" }` |
| `field` | A form field exposed by name: `{ name: "DocID", from: "doc_id" }` |
| `passed` | Passed down from the form to a grid by name. Not needed for formulas |

Variable names match **case-insensitively** across components (`docQty` and `docqty`).

### Evaluation order (recompute on every change)

1. **Grid row formulas** for the changed row (`trans_total` = `(trans_qty*trans_price)-trans_discvalue`).
2. **Grid aggregates** (sum of a column over all rows, treating a missing or empty value as 0).
3. **Form variables** (`docQty`, `docTotal`).
4. **Form formula fields** (`doc_qty` has `expression: "docQty"`, `doc_total` has `expression: "docTotal"`).

Write the results into the store like any other field value, with the field's `scale` rounding (decimal.js, round half up).

### The evaluator (`lib/expr/`)

- Parse with `jsep` and evaluate the AST yourself. **Never use `eval`, `Function` or any dynamic code execution.**
- Allowed nodes: literals, identifiers, unary (`-`, `!`), binary (`+ - * / % == != < <= > >= && ||`), conditional (`a ? b : c`), member access only to `Math`, and calls to the allowed functions.
- Names resolve against the current record (header fields; in a grid, the row), then variables, case-insensitively.
- All arithmetic uses `Decimal`. Division by zero, a missing name or `NaN` gives `null` (shown empty) and a development warning. It never throws into the UI.
- Functions:

| Function | Behavior |
|---|---|
| `TODAY()` | Local date |
| `NOW()` | Local date and time |
| `DATEADD(n, date)` | Add `n` days |
| `FDOM(date)`, `EDOM(date)` | First and last day of the month |
| `YEAR(date)`, `MONTH(date)` | Year and month number |
| `ISNA(x, d)` | `d` if `x` is null, empty or not a number, else `x` |
| `Math.round`, `Math.floor`, `Math.ceil`, `Math.max`, `Math.min`, `Math.abs` | As in JavaScript, on Decimal values |

- **`MULTIDISC` and `VATPERCENT` are not defined yet [unknown].** A formula that uses an unknown function is marked `unsupported`: the field keeps the **server value** (read-only) and shows a small info icon. Do not guess their behavior.

### Estimates label

`FormulaField` values for totals show a subtle "estimate" hint (info icon with a tooltip or sheet: "Totals are recalculated by the system when the document moves to the next step") while the document is being edited.

## Grids (`features/grid/`)

An embedded grid comes from a form field with `widget: "grid"` and `gridHdrId`, whose full meta is in `meta.grids["<gridHdrId>"]`.

### Meta used

`rowKey` (row id column), `parentField` (column linking to the header, server-controlled), `rowNumberField` (row number), `canAddRemove`, `saveWithForm`, `columns[]` (with `widget`, `type`, `hidden`, `readonly`, `update`, `scale`, `pickerHdrId`, `expression`), `variables[]`.

### Phone: cards plus a row editor

- Each row is a **compact card** showing the item (for example `item_no` and `item_desc`), then the numbers (`qty x price = total`) built from the grid's visible columns: the first picker or text pair as the title and subtitle, and up to three number or money columns. Show the row number (`rowNumberField`) as "No".
- Tapping a card opens the **RowSheet** (bottom sheet) with all visible columns as fields, using the same widget registry. Changes apply to the store immediately; "Done" closes the sheet.
- "Add row" appends a new empty row and opens the RowSheet. New rows have no `rowKey` value and a generated `__cid`.
- "Remove" is available only when `canAddRemove` is true. Removing a **saved** row (it has a `rowKey` value) adds its id to `deleted`; removing a new row just drops it. Ask for confirmation.
- A footer shows the grid totals from the grid's `sum` variables (formatted, labelled as estimates).
- Row numbers: show `index + 1` for display; the server assigns the stored number.

### Tablet and desktop: table

An editable table with the visible columns, inline editing, the same widgets, and keyboard navigation (Tab and Enter move across cells). Virtualize above 100 rows.

### Read-only grids

A grid with `canAddRemove: false` hides "Add" and "Remove". Columns with `readonly: true` or `update: false` and no `expression` are not editable in the RowSheet.

### Grid formulas

A column with an `expression` is computed (like `trans_total`): read-only, recomputed when its inputs change. It is not sent on save when its `update` is false.

## Building the save payload (`lib/payload/`)

### Which fields

For the header: every field in the form meta with `name` set and `update === true`, **plus nothing else**. Exceptions and rules:

| Field kind | Sent? |
|---|---|
| `update: true`, editable, has a value | Yes |
| `update: true`, hidden (`cust_id`, `cc_id`) | Yes (from `/new`, a picker, or the loaded record) |
| `update: true`, `widget: "formula"` (`doc_qty`, `doc_total`) | **Yes**, with the computed value (formula values are saved as sent) |
| `update: true`, `readonly: true`, not a formula (`doc_no`, `doc_id`) | **No** (the server assigns it or ignores it) |
| `update: false` (`cust_no`, `cust_name` display fields, `docflow_seq`) | **No** |
| Layout rows (no `name`) | No |

For each grid with `saveWithForm: true`, send its rows the same way, using the grid's columns: `update === true`, and the formula exception. For a **new** row do not send `rowKey`; for an existing row send the `rowKey` value. Do not send the parent field (`parentField`) or the row number: the server sets them.

### Shape

```json
{
  "schemaVersion": "26966969",
  "header": { "doc_date": "2026-11-04", "cust_id": 1, "cc_id": 1, "doc_qty": "10", "doc_total": "550000", "doc_remark": "..." },
  "grids": { "132": { "rows": [ { "item_id": 1, "trans_qty": "10", "trans_price": "55000", "trans_discvalue": "0", "trans_remark": "" } ],
                      "deleted": [ 88123 ] } }
}
```

- Decimals and numbers go as **strings** in canonical form (`"10"`, `"55000.5"`), never as floats. Integers may be numbers.
- Dates are ISO `yyyy-MM-dd`, date and time `yyyy-MM-ddTHH:mm:ss` (local, no zone), booleans `true` or `false`.
- Empty text fields are sent as empty strings; empty numbers, dates and ids as `null` (omit a field only if it is not in the store).
- Create: `POST /v1/forms/{hdrId}/records`. Update: `PUT /v1/forms/{hdrId}/records/{recordId}`, including `deleted` ids for removed saved rows.

## Saving

1. Run the formulas once more, build the payload, and disable the Save button (`status = saving`).
2. Send with a new `Idempotency-Key` (reuse it for a retry of the same payload, `docs/03`).
3. **On success** replace `original`, `header` and `grids` with the **server response** (do not merge). Clear `dirty`, errors and drafts. For a create, navigate (replace history) to `/f/:hdrId/:newId` using the saved id from `idField`. Show a "Saved" toast.
4. **On `validation_failed`:** map `details[]` to the store. A `path` like `header.doc_date` or `grids.132.rows[2].trans_qty` marks that field. Row `[2]` is the index in the order sent. Scroll to the first error, open the RowSheet for a grid row error, and show a summary toast ("3 fields need attention"). Details without a path show in a dialog.
5. **On `schema_stale`:** fetch the meta again and keep the user's edited values for fields that still exist, drop values for fields that were removed, then ask the user to review before saving again.
6. **On `conflict` with `in_progress`:** wait 2 seconds and retry once with the same key. With `key_reused`: generate a new key only if the user changed the data, else show an error.
7. **On `rule_violation`:** show the message in a dialog; do not clear the form.
8. **On network error or timeout:** keep the form, show "Could not save. Check your connection." with a Retry that reuses the same key.

### Editable or read-only

- `meta.canSave` false means the form is read-only (no Save).
- **While the flow endpoint is not available** (`docs/07`), treat a loaded record whose `header.docflow_seq` is present and not `0` as read-only (the server does not allow changes to such documents). Show "This document can no longer be edited."
- When the flow endpoint exists, use its `current.canEdit` instead.

### Unsaved changes and drafts

- A route guard asks to confirm leaving when `dirty` is true.
- **Drafts:** autosave the store (header, grids, deleted, `schemaVersion`) to IndexedDB every few seconds after a change, keyed by `(userId, hdrId, recordId | "new")`. When opening a form with a draft, offer "Restore draft" or "Discard". Delete the draft after a successful save or on logout. Do not store a draft whose `schemaVersion` differs from the loaded meta.

## Acceptance (for this part)

- With the golden fixtures, the form renders at 360 px and 1280 px: tabs, inline pairs, hidden fields kept, the label text sanitized, the grid as cards and as a table.
- Picking an item copies `item_id`, `item_no`, `item_desc`, `item_unit`, `trans_price` into the row; recalculation updates `trans_total`, `docQty`, `docTotal`, `doc_qty`, `doc_total`.
- The payload for the create fixture contains exactly the `update: true` fields, formula values as strings, no `doc_no`, no `trans_idx`, no `doc_id` in rows.
- Create succeeds against the mock, the store is replaced by the response and the route changes to the new id.
- A `validation_failed` fixture marks the right grid row and field. `schema_stale` reloads and keeps edits.
- No `eval`, no `parseFloat`, no `v-html` (lint passes). Formula evaluator tests include hostile expressions (`constructor`, `__proto__`, function calls not in the allowlist).
