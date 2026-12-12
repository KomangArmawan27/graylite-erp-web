# 10. Sidebar menu

**Status:** change request for the front end. Where this file differs from `docs/04` (app shell) or `docs/05` (menu), **this file wins for the menu and the shell navigation**.

## Scope

The front end works as expected today. **Do not change anything that already works** (login, API client, browser list, form, grid, tests). This change is limited to the **navigation**: a sidebar that shows the menu on every signed-in screen.

Allowed work: `AppShell`, a new `features/menu` sidebar (components, composables, adapters), the menu schemas and fixtures, the feature flags module, and tests. Do not change the backend or its contract. Missing backend pieces go to section 10.

## What the user gets

- A **sidebar menu** that is always available after login: a persistent panel on desktop, a drawer on phone and tablet.
- The tree comes from the new endpoint `GET /v1/menu/tree` (backend spec `17-menu-tree-from-control-objects`), which mirrors the old app's menu: modules, groups, screens and separators, already filtered for the user's roles.
- If that endpoint is not available, the same sidebar is built from the existing flat `GET /v1/menu` (grouped by `module` and `group`), so the feature is deliverable **now**.

## Feature flags (`src/config/features.ts`)

```
VITE_FEATURE_MENU_TREE=false        # true: use GET /v1/menu/tree; false: use the flat GET /v1/menu
VITE_MENU_SHOW_UNSUPPORTED=false    # true: show unavailable screens disabled; false: hide them
```

Add `menuTree` and `menuShowUnsupported` to the existing `features` object. A flag off means the other path runs; nothing breaks.

## Data

### Tree endpoint (documented, not yet seen in a real response)

`GET /v1/menu/tree` returns `{ source, count, items }`. `items` are top-level nodes; folders have `children`. Node `type` is `folder`, `screen` or `separator`.

```json
{
  "source": "control.objects",
  "count": 12,
  "items": [
    { "id": 1, "type": "folder", "caption": "Sales", "title": null, "iconKey": "sales", "shortcut": null,
      "children": [
        { "id": 6, "type": "screen", "caption": "Sales Invoice", "title": null, "iconKey": null, "shortcut": null,
          "command": "Browser.Sales.Invoice", "hdrId": 140, "screenType": "browser",
          "detailHdrId": 141, "supported": true, "reason": null }
      ] }
  ]
}
```

Screen nodes: `supported` is true only for screens this app can open (today: browsers). `reason` is `unsupported_type` or `unknown_screen` when it is false. Captions are already plain text; icon paths of the old app are never sent (`iconKey` is a short key such as `sales`, `accounting5`, `people`, `schedule32`).

### Fixture

Add `src/mocks/fixtures/menu_tree_sample.json` with a **synthetic** tree that follows the shape above (include a nested folder three levels deep, a separator, an unsupported screen, an unknown screen, a `None`-free tree since the server already filters). Add a `_comment`: "synthetic, replace with a real response". Add the MSW handler for `/v1/menu/tree`.

### Zod schema (`api/schemas/menuTree.ts`)

A recursive discriminated union on `type` (use `z.lazy`). Schemas are lenient on extra properties. Unknown `type` values are dropped with a development warning, never a crash.

```ts
type MenuNodeRaw = FolderRaw | ScreenRaw | SeparatorRaw
// folder:    { id, type:'folder', caption, title|null, iconKey|null, shortcut|null, children: MenuNodeRaw[] }
// screen:    { id, type:'screen', caption, title|null, iconKey|null, shortcut|null, command, hdrId|null,
//              screenType|null, detailHdrId|null, supported, reason|null }
// separator: { id, type:'separator', caption }
```

## Adapters (`features/menu/adapters.ts`)

Both sources produce the **same view model**, so the sidebar does not care where the tree came from.

```ts
interface SidebarNode {
  key: string                 // 'n-<id>' for the tree, 'm-<module>' / 'g-<module>-<group>' / 's-<hdrId>' for the flat menu
  kind: 'folder' | 'screen' | 'separator'
  label: string               // caption (htmlToText applied again as a safety net)
  subtitle: string | null     // title, only for screens when different from the label
  iconKey: string | null
  shortcut: string | null
  depth: number
  to: string | null           // '/b/<hdrId>' when supported and hdrId is not null
  disabled: boolean           // screen that cannot be opened
  disabledReason: string | null
  hdrId: number | null
  children: SidebarNode[]
  ancestors: string[]         // keys of parents, outermost first
  searchText: string          // lower-case caption + title + shortcut + command
}
```

### `fromTree(response)`

1. Convert nodes recursively; keep the server order. Do not re-sort.
2. `to` is `/b/${hdrId}` only when `supported && hdrId != null && screenType === 'browser'`. Otherwise the screen is `disabled` with a reason text (`unsupported_type`: "Not available in the web app yet", `unknown_screen`: "This screen is not configured").
3. **Hide or show unavailable screens:** when `menuShowUnsupported` is false, remove disabled screens.
4. **Re-prune after hiding:** remove folders with no remaining screens, and separators that are first, last or consecutive among their siblings.
5. A depth limit of 6 and a visited set protect against bad data.

### `fromFlat(response)` (fallback)

From `GET /v1/menu`: module becomes a top-level folder, group a child folder (screens with `group: null` sit directly under the module), each item a screen with `to: '/b/<hdrId>'`, `supported: true`. Keep the server order (module, group with nulls first, caption). The group name is the subtitle of repeated captions.

### Choosing the source (`features/menu/useMenu.ts`)

```
if menuTree flag on:  try GET /v1/menu/tree
   on 404, 405, 500 config_error, or a Zod failure: log once (development), fall back to the flat menu for this session
else: GET /v1/menu
```

Query keys: `['menu', 'tree', userId]` and `['menu', 'flat', userId]`, `staleTime` 5 minutes. Clear on logout (already part of `queryClient.clear()`).

## Layout (`layouts/AppShell.vue`)

| Width | Behavior |
|---|---|
| 1024 px and up | **Persistent sidebar** on the left, 280 px wide. A button (and `Ctrl+B`) collapses it to a 64 px **icon rail**; the choice is remembered per user |
| 640 to 1023 px | Sidebar hidden by default; a hamburger button in the top bar opens it as an overlay **drawer** |
| under 640 px | Same drawer, up to 85% of the width (max 320 px), safe-area padding, rows at least 44 px high |

Drawer rules: closes on navigation, Escape and backdrop tap; locks the page scroll; traps focus while open and returns it to the hamburger on close.

Prefer the **shadcn-vue `Sidebar` component** if it fits (it provides the provider state, the collapsible icon mode and the mobile sheet). Add it with the CLI and theme it with the existing Tailwind tokens (add sidebar tokens for light and dark mode). If it cannot render the nested tree described here, build the sidebar from Reka UI primitives and Tailwind. Check whether Reka UI's tree primitives satisfy the keyboard model below before writing your own.

### Sidebar sections (top to bottom)

1. **Header:** app name or logo (use the neutral name until the owner decides), and the collapse button on desktop.
2. **Search field** (`/` or `Ctrl+K` focuses it when no input is focused).
3. **Recent** (collapsible): the last 8 opened screens (`hdrId`, label), per user, in `localStorage`. Only screens that still exist in the current tree are shown. Hidden while searching.
4. **Tree** (scrolls independently).
5. **Footer:** user name, a "Show unavailable" toggle (only when the flag allows), and Logout.

The home route `/` becomes a **landing page** on desktop (a greeting, the recent screens, a hint to use the menu). On phone, `/` shows the same tree **full-page** so the first screen is never empty.

## Tree behavior

### Rows

- **Folder row:** a chevron (rotates), optional icon, label. Click or Enter toggles. `aria-expanded` is set. Several folders can be open at once.
- **Screen row:** a router link to `/b/:hdrId`. Optional icon, label, the `subtitle` in muted small text, and the `shortcut` (right-aligned, muted, desktop only).
- **Disabled screen row** (only when unavailable screens are shown): not a link, `aria-disabled="true"`, muted, with the reason in a tooltip (desktop) or a small "Soon" tag (touch).
- **Separator:** a thin line (`role="separator"`).
- Indent by depth (about 12 px per level, capped at 4 levels of indent; deeper levels keep the cap).
- Icons are shown for top-level folders; deeper rows show only the chevron (folders) or a small file icon (screens).

### Active state and expansion

- The active screen is the one whose `to` equals the current `/b/:hdrId`. Highlight it and mark it `aria-current="page"`.
- On every route change, **expand the active screen's ancestors** and scroll it into view (`block: 'nearest'`).
- Expanded folder keys are remembered per user (`sidebar.expanded.<userId>`). Drop keys that no longer exist in the tree.
- First visit (no stored state): expand the top-level folder that contains the active screen; otherwise leave everything collapsed.

### Rail mode (desktop, collapsed)

Show only the top-level icons (a default icon when `iconKey` is missing), with a tooltip of the label. Clicking an icon expands the sidebar and opens that folder.

### Search

- A 150 ms debounce over `searchText` (case-insensitive, matches caption, subtitle, shortcut and command).
- Show a **filtered tree**: matching nodes plus their ancestors, ancestors force-expanded, matched text highlighted. Disabled screens follow the same flag rules.
- **Enter** opens the first matching supported screen; an **exact shortcut match** (for example typing `SO`) wins over other matches.
- **Escape** clears the search and restores the previous expanded state.
- An empty result shows "No menu items match".
- Search is client-side only.

### Keyboard (ARIA tree pattern)

The tree has `role="tree"`, nodes `role="treeitem"`, child lists `role="group"`, with one tab stop and roving focus:

| Key | Action |
|---|---|
| Up, Down | Move between visible rows |
| Right | Expand a closed folder; on an open folder move to its first child |
| Left | Collapse an open folder; otherwise move to the parent |
| Home, End | First and last visible row |
| Enter, Space | Activate (toggle a folder, open a screen) |
| Printable character | Type-ahead to the next row whose label starts with it |

## Icons (`features/menu/icons.ts`)

Map `iconKey` to a lucide icon. Match by **prefix, ignoring trailing digits** (`accounting5` and `accounting` are the same, `schedule32` is `schedule`). Unknown or missing keys get a neutral icon. Keep the map in this one file.

| iconKey prefix | Icon |
|---|---|
| `sales` | `ShoppingCart` |
| `accounting` | `Calculator` |
| `purchasing` | `ShoppingBag` |
| `inventory` | `Boxes` |
| `people` | `Users` |
| `schedule` | `CalendarDays` |
| `bill` | `Receipt` |
| `report` | `BarChart3` |
| `implementator` | `Wrench` |
| (folder, other) | `Folder` |
| (screen, other) | `FileText` |

Do not load any image from the old app. Do not render `iconKey` as a path.

## Performance and safety

- Render children only while a folder is expanded (`v-if`). A few hundred nodes need no virtualization.
- Memoize the adapter output with the query data.
- No `v-html`. Labels use text interpolation. The adapter applies `htmlToText` to captions as a safety net.
- Navigation is only through the router links built from `hdrId`; never build a URL from `command` or any string sent by the server.

## Tests (`docs/08` rules apply)

**Unit**

1. `fromTree`: nesting, order kept, `to` only for supported browsers, disabled reasons, hiding unavailable screens, re-pruning of empty folders and edge or consecutive separators, depth limit, unknown node `type` dropped.
2. `fromFlat`: module, group and screen mapping from `menu.json`, items with `group: null`, order kept.
3. Source selection: flag off uses flat; flag on uses the tree; a 404 or a bad shape falls back once.
4. Expansion: ancestors of the active screen, persistence per user, stale keys dropped, first-visit rule.
5. Search: caption, shortcut and command matches, ancestors kept, exact shortcut wins, Escape restores.
6. Icon mapping: prefix rule, trailing digits, unknown keys, no path rendering.

**Component**

- Render the sidebar from both fixtures: folders toggle, active highlight and `aria-current`, disabled rows, separators, recents, collapse to rail and back.
- Keyboard model of the tree.
- axe checks for the sidebar and the drawer.

**E2E (Playwright)**

| ID | Flow |
|---|---|
| S1 | Desktop: the sidebar is visible after login, opening a screen highlights it and expands its parents, a reload keeps the collapsed or expanded state |
| S2 | Desktop: `Ctrl+B` collapses to the rail; clicking an icon expands it |
| S3 | Phone: the hamburger opens the drawer, selecting a screen closes it and navigates, Escape closes it, no horizontal scroll |
| S4 | Search: typing filters, Enter opens the match, an exact shortcut opens its screen |
| S5 | Tree endpoint returns 404: the sidebar still appears from the flat menu |
| S6 | `VITE_MENU_SHOW_UNSUPPORTED` on and off |

## Out of scope

Workspace tabs (open documents as tabs), favorites or pinning, per-user menu editing, icon images from the old app, a `Form.*` or grid screen route (the tree marks these unsupported for now).

## Backend requests (add to `docs/09`)

| # | Request | Workaround until fixed |
|---|---|---|
| B9 | A real `GET /v1/menu/tree` response (from `docs/17` on the backend) for a narrow role and for the General role | Synthetic fixture and the flat fallback |
| B10 | The list of `iconKey` values in the real table | The prefix map above and a default icon |
| B11 | The meaning of `title` (the old `object_display`) and `shortcut` | `title` is shown as the subtitle, `shortcut` as a hint and in search |

## Acceptance

- With the tree flag **off**, the sidebar renders from the flat menu on desktop, tablet and phone, and everything else in the app behaves as before.
- With the flag **on** and the synthetic fixture: nested folders, separators, disabled or hidden unavailable screens, icons, recents and search all work.
- Keyboard and screen reader checks pass; no horizontal page scroll at 360 px; the drawer traps focus and restores it.
- Fallback to the flat menu works when the tree endpoint fails.
- Lint, typecheck and all existing tests still pass unchanged.