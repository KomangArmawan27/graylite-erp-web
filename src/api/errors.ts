import type { ErrorDetail } from './schemas/errors'

export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  details: ErrorDetail[]

  constructor(status: number, code: string, message: string, requestId?: string, details: ErrorDetail[] = []) {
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

  get userMessage(): string {
    switch (this.code) {
      case 'forbidden':
        return this.isWritesDisabled ? 'Saving is turned off on this server.' : 'You do not have access.'
      case 'not_found':
        return 'The requested record or screen was not found.'
      case 'validation_failed':
        return 'Please correct the validation errors on the form.'
      case 'schema_stale':
        return 'The form configuration has changed. Please review your updates.'
      case 'db_unavailable':
        return 'Database is currently unavailable. Please retry shortly.'
      case 'query_timeout':
        return 'Taking too long. Narrow the filters and try again.'
      case 'not_implemented':
        return 'This action is not available yet.'
      default:
        return this.message || 'An unexpected error occurred.'
    }
  }
}
