import type { ErrorDetail } from './schemas/errors'

export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  details: ErrorDetail[]

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    details: ErrorDetail[] = []
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
    this.details = details
  }

  get firstDetailCode(): string | undefined {
    return this.details[0]?.code
  }

  private hasDetailCode(code: string): boolean {
    return this.details.some((d) => d.code === code)
  }

  get isWritesDisabled(): boolean {
    return (
      this.code === 'writes_disabled' ||
      (this.code === 'forbidden' && this.hasDetailCode('writes_disabled'))
    )
  }

  get isRoleNotAllowed(): boolean {
    return (
      this.code === 'role_not_allowed' ||
      (this.code === 'forbidden' && this.hasDetailCode('role_not_allowed'))
    )
  }

  get isInProgress(): boolean {
    return (
      this.code === 'in_progress' ||
      (this.code === 'conflict' && this.hasDetailCode('in_progress'))
    )
  }

  get isKeyReused(): boolean {
    return (
      this.code === 'key_reused' ||
      (this.code === 'conflict' && this.hasDetailCode('key_reused'))
    )
  }

  get isStaleState(): boolean {
    return (
      this.code === 'stale_state' ||
      (this.code === 'conflict' && this.hasDetailCode('stale_state'))
    )
  }

  get isFlowNotSupported(): boolean {
    return this.code === 'flow_not_supported'
  }

  get userMessage(): string {
    if (this.isWritesDisabled) {
      return 'Saving/deleting is turned off on this server.'
    }
    if (this.isRoleNotAllowed) {
      return 'You do not have permission for this action.'
    }
    if (this.isInProgress) {
      return 'Another save is in progress. Retrying...'
    }
    if (this.isKeyReused) {
      return 'This save request conflicted with a previous request.'
    }
    if (this.isStaleState) {
      return 'The document state changed. Please review the latest state.'
    }

    switch (this.code) {
      case 'unauthorized':
        return 'Your session has expired. Please sign in again.'
      case 'transition_not_allowed':
        return 'This status transition is not allowed.'
      case 'forbidden':
        if (this.hasDetailCode('no_detail_form') || this.hasDetailCode('no_referencing_browser')) {
          return 'This screen does not support adding or deleting records.'
        }
        if (this.hasDetailCode('grid_readonly')) {
          return 'Line items in this section cannot be modified.'
        }
        return 'You do not have access.'
      case 'flow_not_supported':
        return 'Document workflow is not configured for this screen.'
      case 'not_found':
      case 'wrong_screen_type':
        return 'The requested record or screen was not found.'
      case 'validation_failed':
        if (this.hasDetailCode('unknown_field') || this.hasDetailCode('unknown_grid')) {
          return 'The form payload did not match the server configuration. Please reload the screen.'
        }
        return 'Please correct the validation errors on the form.'
      case 'invalid_filter':
        return 'One or more filter values are invalid.'
      case 'invalid_sort':
        return 'The selected sort order is not supported.'
      case 'schema_stale':
        return 'The form configuration has changed. Please review your updates.'
      case 'conflict':
        return this.message || 'A conflict occurred while saving.'
      case 'rule_violation':
        return this.message || 'A business rule prevented this action.'
      case 'result_too_large':
        return 'Too many results. Please narrow your filters.'
      case 'config_error':
        return 'This screen is unavailable.'
      case 'db_unavailable':
        return 'Database is currently unavailable. Please retry shortly.'
      case 'query_timeout':
        return 'Taking too long. Narrow the filters and try again.'
      case 'not_implemented':
        return 'This action is not available yet.'
      case 'timeout':
        return 'The request timed out. Check your connection and try again.'
      case 'network_error':
        return 'Could not reach the server. Check your connection.'
      default:
        return this.message || 'An unexpected error occurred.'
    }
  }
}
