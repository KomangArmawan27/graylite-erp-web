import type { AdaptedVariable } from '../../api/adapters/form'
import type { CommandAction } from '../../api/schemas/commands'

export interface CommandActionHandlers {
  onRefresh: () => void | Promise<void>
  onSave?: () => void | Promise<void>
  onAlert: (message: string) => void
}

/**
 * Extract only allowed `kind === 'field'` variables by name,
 * skipping any name starting with `_`.
 */
export function buildCommandValues(
  variables: AdaptedVariable[] | undefined,
  header: Record<string, unknown> | undefined
): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  if (!variables || !header) return values

  for (const v of variables) {
    if (v.kind !== 'field') continue
    if (!v.name || v.name.startsWith('_')) continue
    if (!v.from) continue
    const val = header[v.from]
    if (val !== undefined) {
      values[v.name] = val
    }
  }
  return values
}

export function screenHasDocIdVariable(variables: AdaptedVariable[] | undefined): boolean {
  if (!variables) return false
  return variables.some((v) => v.kind === 'field' && v.name.toLowerCase() === 'docid')
}

export async function executeCommandActions(
  actions: CommandAction[],
  handlers: CommandActionHandlers
): Promise<void> {
  for (const action of actions) {
    switch (action.type) {
      case 'refresh':
        await handlers.onRefresh()
        break
      case 'save':
        if (handlers.onSave) {
          await handlers.onSave()
        }
        break
      case 'alert':
        if (action.message) {
          handlers.onAlert(action.message)
        }
        break
      case 'openReport':
        handlers.onAlert('Reports are not available yet.')
        break
      case 'openLink':
        handlers.onAlert('This action is not available yet.')
        break
      default:
        // Unknown action types are ignored safely
        break
    }
  }
}
