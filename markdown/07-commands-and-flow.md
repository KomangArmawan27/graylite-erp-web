# 07. Commands and document flow (feature-flagged)

Both features rely on backend behavior that is **documented but not yet verified** with real responses. Build them against the mock API, keep them **off by default**, and turn a flag on only after the backend is checked (`docs/09`).

## Feature flags (`src/config/features.ts`)

```ts
export const features = {
  editExisting: import.meta.env.VITE_FEATURE_EDIT_EXISTING === 'true',
  commands:     import.meta.env.VITE_FEATURE_COMMANDS === 'true',
  flow:         import.meta.env.VITE_FEATURE_FLOW === 'true',
  pickerSearch: import.meta.env.VITE_FEATURE_PICKER_SEARCH !== 'false',
}
```

Rules:

- A flag off means the feature's UI is **absent**, not disabled with an error.
- Components read flags only from this module.
- Each flag has a test for both states.

| Flag | Needs | Default |
|---|---|---|
| `editExisting` | `GET` and `PUT` on `/v1/forms/{hdrId}/records/{recordId}` | off |
| `commands` | `POST /v1/screens/{hdrId}/commands/{cmdId}/run` | off |
| `flow` | `GET .../records/{recordId}/flow` and, later, `POST .../flow/transitions` | off |
| `pickerSearch` | `GET /v1/pickers/{hdrId}/rows` | on (needed to create documents; verify early) |

## Commands

Commands are toolbar buttons defined in the configuration, for example "Print SO" or "Create PL" on a sales order form. They run a stored procedure on the server.

### Where they come from

`commands[]` in form meta and browser meta: `{ id, name, confirm, order }`. The server already filters them by the user's roles. Names have no HTML.

### UI

- **Form:** a command bar in the sticky bottom area (phone: a "More" sheet listing the commands). Order by `order`.
- **Browser:** an overflow menu in the header.
- A command that needs a saved record (it uses `DocID`) is **disabled on a new, unsaved form** with a hint ("Save the document first").
- If the form has unsaved changes, ask: "Save before running?" (Save and run, Run without saving, Cancel).

### Running (`POST /v1/screens/{hdrId}/commands/{cmdId}/run`)

1. If `confirm` is a non-empty string, show a confirmation dialog with that text.
2. Send `{ "values": { ... } }` with the variables the command may need. Use the form's `variables` of kind `field` (`DocID` from the record id, `CustID`, ...), by name. Do not send anything with a name starting with `_` (the server ignores it). Send only the names that exist as variables on the screen.
3. Disable the command button while running and show progress.

### Response

```json
{ "ok": true, "message": null, "actions": [ { "type": "refresh" } ], "dropped": 0 }
```

Handle `actions` in order. Allowed types only; anything else is ignored.

| `type` | Behavior |
|---|---|
| `refresh` | Refetch the record (form) or rows (browser) |
| `save` | Trigger the form's save |
| `alert` | Show `message` in a dialog or toast |
| `openReport` | **Not available yet**: there is no report endpoint. Show "Reports are not available yet." |
| `openLink` | Not available yet: same message. Never navigate to a URL the server sends |

`message` (if any) is shown after the actions. A non-`ok` response or an error (`forbidden`, `rule_violation`, `conflict`) shows the message from the error. `dropped > 0` is logged in development only.

### Careful with side effects

Some commands create documents or change data ("Create PL"). Always confirm when `confirm` is set, never run a command automatically, never repeat it on a retry. A network error during a command shows "The result is unknown. Check the document before trying again." and does **not** auto-retry.

## Document flow

Every document has a state (`docflow_seq`): for example New Entry, Documented, Approved. The state decides who can edit it and which steps are next. A state change is a server action.

### Data (`GET /v1/forms/{hdrId}/records/{recordId}/flow`)

```json
{
  "doctypeId": 32, "docId": 225,
  "current": { "seq": 0, "label": "New Entry", "color": "red", "canEdit": true, "stateAllowsEdit": true },
  "states": [ { "seq": 1, "label": "Documented", "color": "red", "idx": 1 } ],
  "transitionsKnown": false,
  "transitions": [],
  "history": [ { "flowId": 5064599, "from": 0, "to": 1, "at": "2026-11-05T16:24:34", "user": "Aline", "ok": true, "message": null, "docNo": "" } ]
}
```

Labels and colors are already plain (the server parses them). Still apply the color allowlist from `docs/04`.

### UI (flag `flow`)

- **State banner** at the top of the form: a `Badge` with `current.label` and color. Tapping it opens a **History sheet** (list of steps with time, user, success or the failure message).
- **Editability:** use `current.canEdit` for read-only mode (replaces the interim `docflow_seq` rule in `docs/06`). If `canEdit` is false but `stateAllowsEdit` is true, say "This document is locked by the current rules." Otherwise "This document can no longer be edited."
- **Transitions:** show buttons only for entries returned in `transitions`. If `transitionsKnown` is false or the list is empty, show **no** step buttons. Never build the list from `states` yourself.
- Reload the flow after every save, command and transition.

### Taking a step (`POST .../flow/transitions`, later)

Not enabled on the server by default (`501`). When it is:

1. Confirm: "Move from <from label> to <to label>?". For steps that post to accounting or lock the document, the confirm text names the target state.
2. Block unsaved edits: save first (the step acts on the stored document).
3. Send `{ "from": <current seq>, "to": <target seq> }` with an `Idempotency-Key`.
4. `200`: replace the record with `record` from the response, update the flow, show a toast. The new `doc_no` may now exist: update the title.
5. `202` (`pending`): show "Processing" and poll `GET .../flow` every 2 seconds up to 30 seconds.
6. `409` with `stale_state`: reload the flow and tell the user the document changed.
7. `422 invalid_state` or `rule_violation`: show the message. `403`: show the message, reload the flow.
8. A network error during a step: do not retry automatically. Reload the flow to see whether it happened.

### What the browser rows show

The `flow_state` column in rows is a server-built HTML label. Use `parseFlowState` (`docs/04`). Do not try to reconstruct states from `docflow_seq` in the app.

## Not built

- **Delete** (the server returns `501` by default).
- **Reports and printing** (`openReport` has no endpoint).
- **Import, pivot, dashboard** screens.
- **Standalone grids** (`/v1/grids/...`) until a menu item needs them.

## Acceptance (for this part)

- With the flags off, no command bar, no flow banner and no "edit existing" path exist.
- With the flags on and the mock API: commands show confirmation, send only the allowed variables, and handle `refresh`, `save`, `alert`; unknown actions are ignored.
- Flow banner, history sheet and editability follow the mock; no transition buttons appear when `transitions` is empty.
- Unit tests: action handling, variables sent to commands, flag gating, flow state reducers.
