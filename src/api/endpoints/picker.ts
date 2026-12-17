import { apiClient } from '../client'
import { PickerMetaSchema, PickerRowsSchema, type PickerMeta } from '../schemas/picker'

export async function getPickerMeta(hdrId: number): Promise<PickerMeta> {
  const res = await apiClient.get(`/meta/picker/${hdrId}`)
  return PickerMetaSchema.parse(res.data)
}

export interface NormalizedPickerRows {
  items: Array<Record<string, unknown>>
  page: number
  pageSize: number
  hasMore: boolean
  nextCursor: string | null
}

export interface PickerRowsParams {
  q?: string
  page?: number
  cursor?: string | null
  pageSize?: number
  [key: string]: unknown
}

export async function getPickerRows(
  hdrId: number,
  params: PickerRowsParams = {}
): Promise<NormalizedPickerRows> {
  const requestedPage = Math.max(1, params.page ?? 1)
  const requestedPageSize = Math.min(100, Math.max(1, params.pageSize ?? 50))

  const query: Record<string, unknown> = {
    page: requestedPage,
    pageSize: requestedPageSize,
  }
  if (params.q) query.q = params.q
  if (params.cursor) query.cursor = params.cursor

  for (const [k, v] of Object.entries(params)) {
    if (k === 'q' || k === 'page' || k === 'cursor' || k === 'pageSize' || k.startsWith('_')) {
      continue
    }
    if (v !== undefined && v !== null && v !== '') {
      query[k] = v
    }
  }

  const res = await apiClient.get(`/pickers/${hdrId}/rows`, { params: query })
  const parsed = PickerRowsSchema.parse(res.data)

  if (Array.isArray(parsed)) {
    return {
      items: parsed,
      page: requestedPage,
      pageSize: requestedPageSize,
      hasMore: parsed.length >= requestedPageSize,
      nextCursor: null,
    }
  }

  const items = parsed.items ?? []
  const pageSize = parsed.pageSize ?? requestedPageSize
  const hasMore = parsed.hasMore ?? items.length >= pageSize

  return {
    items,
    page: requestedPage,
    pageSize,
    hasMore,
    nextCursor: parsed.nextCursor ?? null,
  }
}
