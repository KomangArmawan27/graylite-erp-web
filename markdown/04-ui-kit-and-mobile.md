# 04. UI kit, mobile behavior and safety helpers

## Breakpoints and layout

Design for the phone first, then add behavior as the screen grows.

| Width | Name | Layout |
|---|---|---|
| under 640 px | phone | Top bar plus a menu sheet. One column. Cards for lists. Bottom action bars. Bottom sheets for editors and pickers |
| 640 to 1023 px | tablet | Collapsible side navigation. Two-column forms. Table mode for lists (optional toggle) |
| 1024 px and up | desktop | Persistent sidebar. Two or three form columns. Tables, with the same components |

Use Tailwind's `sm:`, `md:`, `lg:` variants. Do not branch on the user agent. Use `useResponsive()` (a composable over `matchMedia`) only when a component must render differently, not just look different.

## App shell (`layouts/AppShell.vue`)

- Top bar: back button when not on home, screen title (truncate), optional actions slot.
- Phone: menu opens as a full-height sheet with search. Tablet: collapsible rail. Desktop: fixed sidebar.
- The menu tree comes from `docs/05`. It always includes a search field and "Recent" items.
- Content area scrolls inside the shell; the page body never scrolls sideways.
- A global toast region and a global "session expired" dialog live here.

## Mobile requirements

1. `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
2. **Safe areas:** add `padding-top: env(safe-area-inset-top)` to the top bar and `padding-bottom: env(safe-area-inset-bottom)` to bottom bars. Provide `pt-safe` and `pb-safe` utilities in the theme.
3. **Heights:** use `100dvh`, never `100vh`.
4. **Touch targets:** at least 44 by 44 px (buttons, list rows, icon buttons).
5. **Inputs:** font size at least 16 px (prevents iOS zoom). Use the right `inputmode`: `decimal` for amounts, `numeric` for integers, `search` for search boxes, and the native date input for dates.
6. **Keyboard:** sticky bottom bars (Save) must stay visible above the on-screen keyboard. Use `useKeyboardInset()` (reads `visualViewport`) to lift them.
7. **No hover-only actions.** Every action works with touch.
8. **Wide content** (tables, long labels) scrolls inside its own container (`overflow-x-auto`). The page never gets a horizontal scrollbar.
9. **Pull to refresh** on lists (with a visible button fallback on desktop).
10. **Lazy load** routes and heavy components. Keep the first load small (target under 250 KB gzipped of JavaScript).

## Components (`components/ui`)

Build these once; every feature uses them.

| Component | Purpose and rules |
|---|---|
| `Button` | variants primary, secondary, ghost, danger; sizes; `loading` state that disables the button and shows a spinner |
| `IconButton` | requires an `aria-label` |
| `BottomSheet` | On phone slides from the bottom (max 90 dvh, drag handle, focus trap, closes with Escape and backdrop). On desktop it renders as a centered dialog or side panel. Used for filters, pickers, row editors |
| `Dialog` | confirmation and message dialogs (Headless UI). Focus trap, Escape, labelled |
| `Toast` and `useToast()` | queue; success, error, info; auto-dismiss except errors with a request id |
| `Skeleton` | list, card, form and table skeletons for loading |
| `EmptyState` / `ErrorState` | icon, message, optional retry. `ErrorState` accepts an `ApiError` and can show the request id in a copyable line |
| `Badge` | small colored label (used for flow state, `color` from the allowlist below) |
| `Tabs` | horizontally scrollable on phone |
| `Section` / `Card` | grouping |
| `SafeHtml` | the **only** place that renders HTML; accepts the output of `sanitize()` |
| `DateRangeChip` | tappable summary of the two date filters that opens a sheet |
| `ConfirmLeave` | guard for unsaved changes |

### Form field components (`components/fields`)

`TextField`, `TextAreaField`, `IntegerField`, `DecimalField` (uses decimal.js and `scale`), `DateField`, `DateTimeField`, `CheckboxField`, `SelectField`, `PickerField` (read-only display with a button that opens the picker sheet), `FormulaField` (read-only computed value, `docs/06`), `LabelText`.

Every field: a visible label tied to the input (`for`/`id`), required indicator, error message linked with `aria-describedby`, disabled and read-only states that are visibly different.

## Theme

- Colors, radius and spacing are theme tokens in `styles.css` (`docs/02`). Use semantic names (`brand`, `danger`, `muted`), not hex values in templates.
- Dark mode follows `prefers-color-scheme`. Every component must work in both. Check contrast (WCAG AA).
- Typography: system or Inter, base 16 px, line height 1.5. Numbers in tables and totals use tabular figures (`tabular-nums`) and right alignment.

## HTML helpers (`lib/html`)

### `sanitize(html: string): string`

DOMPurify with a strict allowlist: tags `b`, `strong`, `i`, `em`, `u`, `br`, `span`, `div`, `p`, `ul`, `ol`, `li`; attributes none except `style` limited by the rule below, or drop `style` entirely and keep only text. Remove scripts, event handlers, links to `javascript:`, images and iframes. Return a plain string.

### `parseFlowState(html: string): { text: string; color: string | null }`

Used for `flow_state` values like `<div style='color:red'>New Entry</div>` or plain `Void`.

1. Extract the text content (strip all tags, decode entities, collapse whitespace).
2. Look for `color: <value>` in a `style` attribute. Accept only a **named color from the allowlist** (`red`, `blue`, `green`, `orange`, `black`, `gray`, `grey`, `purple`, `teal`) or a hex color (`#rgb`, `#rrggbb`). Anything else (including `url(`, `expression(`, `var(`) becomes `null`.
3. Return `{ text, color }`. The UI renders a `Badge` with the text and, if `color` is set, a matching Tailwind-safe token (map names to theme classes; for hex, apply it as an inline style on the badge only).

### `htmlToText(html: string): string`

Plain text of any HTML snippet (captions, labels used in titles).

All three are covered by unit tests with hostile inputs (`<img onerror>`, `<script>`, `style="background:url(...)"`).

## Accessibility

- Semantic elements: `button` for actions, `a` or router links for navigation, `ul` for lists.
- Every interactive element is reachable and operable by keyboard and has a visible focus ring (`focus-visible`).
- Sheets and dialogs trap focus, restore focus on close, and are labelled (`aria-labelledby`).
- Status changes (loading finished, saved, errors) are announced with `aria-live="polite"` regions or the toast region.
- Color is never the only signal: the flow badge always shows text.
- Run axe checks in the component and e2e tests (`docs/08`).

## PWA basics (after the first working screens)

- `vite-plugin-pwa` with a web app manifest (name, icons, `display: standalone`, theme color).
- The service worker caches **only the static app shell and assets**. It does not cache API responses, and it never touches requests with an `Authorization` header.
- Show an "Update available" prompt when a new version is ready.
- No offline data in the first versions. Unsent form drafts are the only locally stored work (`docs/06`).
