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

  get isWritesDisabled(): boolean {
    return this.code === 'forbidden' && this.details.some((d) => d.code === 'writes_disabled')
  }

  get firstDetailCode(): string | undefined {
    return this.details[0]?.code
  }

  get userMessage(): string {
    switch (this.code) {
      case 'unauthorized':
        return 'Your session has expired. Please sign in again.'
      case 'forbidden':
        return this.isWritesDisabled ? 'Saving is turned off on this server.' : 'You do not have access.'
      case 'not_found':
      case 'wrong_screen_type':
        return 'The requested record or screen was not found.'
      case 'validation_failed':
        return 'Please correct the validation errors on the form.'
      case 'invalid_filter':
        return 'One or more filter values are invalid.'
      case 'invalid_sort':
        return 'The selected sort order is not supported.'
      case 'schema_stale':
        return 'The form configuration has changed. Please review your updates.'
      case 'conflict':
        if (this.firstDetailCode === 'in_progress') {
          return 'Another save is in progress. Retrying...'
        }
        if (this.firstDetailCode === 'key_reused') {
          return 'This save request conflicted with a previous request.'
        }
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
