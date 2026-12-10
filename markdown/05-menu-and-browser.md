# 05. Menu and browser screens

Verified against real responses: menu, browser meta, and the first page of browser rows (`docs/01`). Paging beyond the first page, search and sort are **[documented]**; build them, but check them against the real API when you can.

## Menu (home, `/`)

**Data:** `GET /v1/menu` returns `{ count, items }` (`docs/01`). Each item has `hdrId`, `code`, `caption`, `type`, `module`, `group` (nullable), `detailHdrId` (nullable).

### Building the tree

1. Group items by `module`, then by `group` (items with `group: null` sit directly under the module).
2. Keep the server order (module, group with nulls first, caption). Do not re-sort.
3. Captions can repeat across groups (for example several "Sales Order"). Always show the **group as a subtitle** on the item, and show the module as the section title.
4. Only `type: "browser"` items exist today. Render other types as disabled with "Not available yet" if they ever appear, and never crash on an unknown type.
5. Captions are plain text (the server strips HTML). Still render with normal text interpolation.

### Behavior

- Phone: modules as collapsible sections; groups as sub-sections; items as full-width rows (at least 44 px high).
- Search field at the top: filters by caption, group and module, case-insensitive, instant, client-side. When searching, show a flat result list with the module and group as subtitle.
- **Recent items:** the last 8 opened screens (`hdrId`, caption, module, group), per user, in `localStorage`. Shown above the tree.
- Tapping an item goes to `/b/:hdrId`.
- States: skeleton while loading, empty state ("No screens available for your account"), error state with retry.

## Browser (`/b/:hdrId`)

### Loading

1. Fetch browser meta (`GET /v1/meta/browser/{hdrId}`), adapted (`docs/03`).
2. Do **not** fetch rows until every `required` filter has a value (the server answers `422 invalid_filter` otherwise).
3. Fetch rows with `useInfiniteQuery` (`GET /v1/browsers/{hdrId}/rows`) using the filter values, `q`, `sort`, `pageSize=50` and the `cursor` from `nextCursor`.
4. On `invalid_cursor`, reset to page 1.

If the server returns `wrong_screen_type` or `not_found` for the `hdrId`, show the not-found state.

### Filter bar

Built from `meta.filters` (skip `hidden: true` ones, but still send their defaults).

| Filter `type` | Input |
|---|---|
| `date` | Native date input |
| `integer`, `number` | Numeric input |
| text | Text input |
| anything else | Text input |

- Initial values are the `default` values. If a required filter has no default, the user must enter it.
- **Phone with two date filters (the common case):** show one `DateRangeChip` ("09-11-2025 to 30-11-2026") that opens a bottom sheet with both dates and an Apply button. With three or more filters, a "Filters" button opens the sheet and shows a count badge of non-default filters.
- **Tablet and desktop:** inline filter fields above the list.
- Changing filters refetches from page 1 after Apply (phone) or after a short debounce (desktop).
- Validate that "from" is not after "to" for a date pair named like `ADate`/`BDate` only if both are date filters; otherwise show a hint, do not block.
- **Search (`q`):** a search box with a 300 ms debounce. It searches visible text columns on the server. A 100 character limit.
- **Sort:** a menu limited to visible columns of types text, date, integer, number and money. It sends `sort=<column>:<asc|desc>`. The default order is the server's (date descending). Show the active sort.

### List: cards (phone) and table (tablet and up)

#### Card layout from `meta.layout`

```
+---------------------------------------------+
| <title>                         <date>      |
| <subtitle>                                  |
| [badge] [badge]                             |
| <metric label>: <value>   <metric label>... |
| v details                                   |
+---------------------------------------------+
```

| Slot | Source | Rules |
|---|---|---|
| title | `layout.title` column | If the value is empty, show "New entry #<rowKey value>" |
| date | `layout.date` | Formatted `dd-MM-yyyy` |
| subtitle | `layout.subtitle` | One line, truncated |
| badge | `layout.badge[]` | A value that looks like HTML (`flow_state`) goes through `parseFlowState` and renders a `Badge`. Booleans render as "Yes" or "No" badges |
| metrics | `layout.metrics[]` | Right-aligned; `money` and `number` formatted with `scale`; label is the column caption |
| details | `layout.details[]` | Collapsed by default; "Show more" expands; also includes all other visible columns not used above, in column order |

Rules:

- Hidden columns are never shown, but **always kept in the row** (the row key and state values are needed).
- Do not rely on the layout names existing. If `layout` is missing or a named column is not in `columns`, compute a fallback from the columns: title is the first visible column whose name ends in `_no` or `_code` or is `doc_no`, else the first visible text column; date is `dateColumn` or the first visible date; subtitle is the widest visible text column not used; badge is visible columns named like `state`, `status` or `flow`; metrics are up to three visible `money`, `number` or `integer` columns whose name does not end in `_id`; details are the rest.
- Money and number values use `Decimal` and `scale`; never `Number()`.
- A row is one big tap target. Row actions never live on the card.

#### Table mode (width 768 px and up)

- Columns are the visible columns in the given order. `width` is a hint for the initial width (clamp 60 to 360 px).
- Sticky header, horizontal scroll inside the container, right-aligned numbers, `tabular-nums`.
- Clicking a header changes the sort (server side).
- Virtualize rows above 200 loaded items.
- A toggle lets tablet users switch between cards and table; remember the choice per user.

### Paging

- **Infinite scroll** with an "intersection observer" sentinel at the end of the list, plus a visible "Load more" button as a fallback.
- Show a small skeleton at the bottom while loading the next page.
- Show "End of list" when `hasMore` is false and there are items.
- `hasMore` and `nextCursor` come from the server. Never compute pages yourself.

### Opening a row

- A row opens the form only when `meta.detailHdrId` is not null. Navigate to `/f/:detailHdrId/:recordId` where `recordId` is the row's `rowKey` value.
- If `detailHdrId` is null the list is read-only: rows are not tappable (no chevron, no hover style).
- Opening an **existing** record depends on a backend endpoint that is not verified yet (`docs/09`). Until `VITE_FEATURE_EDIT_EXISTING` is on, a row tap shows the read-only message "Opening existing documents is not available yet." (the mock API supports it for development).

### Add

- A floating "+" button (phone) or an "Add" button (tablet and up) appears only when `meta.canAdd` is true **and** `meta.detailHdrId` is not null. It goes to `/f/:detailHdrId/new`.
- `canRemove` is not used yet (delete is disabled on the server).

### Commands

`meta.commands` (toolbar buttons) go into an overflow menu. Behind `VITE_FEATURE_COMMANDS` (`docs/07`). Hide the menu when the flag is off.

### States

| State | UI |
|---|---|
| Loading meta | Skeleton for the header and filters |
| Loading rows (first page) | Skeleton cards |
| Empty | "No documents for these filters" with a "Change filters" button |
| Error | `ErrorState` with the message by `code` (`docs/03`) and a Retry |
| `db_unavailable`, `query_timeout` | Banner with retry; keep the old list visible if there was one |
| Refreshing | Pull to refresh on phone; a refresh button on larger screens |

### Persisting UI state

Keep per `hdrId` and per user in `localStorage`: filter values the user changed (not the defaults), sort, view mode (cards or table), expanded state of the menu. Clear them on logout. Never restore a filter value into a different `hdrId`.

## Acceptance (for this part)

- With the golden fixtures, the menu and a browser render at 360 px and at 1280 px, with correct card slots, flow badge, formatted money and dates, and no HTML injection.
- A browser with `detailHdrId: null` has no Add button and untappable rows.
- Required filters block the rows request until set; changing a filter refetches from page 1.
- `invalid_cursor` resets to the first page; other errors show the right state.
- Unit tests: tree building, fallback layout, filter adapter, card slot rules, empty-title fallback.
