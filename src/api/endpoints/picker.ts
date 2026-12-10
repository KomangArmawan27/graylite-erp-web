import { apiClient } from '../client'
import { PickerMetaSchema, PickerRowsSchema, type PickerMeta, type PickerRows } from '../schemas/picker'

export async function getPickerMeta(hdrId: number): Promise<PickerMeta> {
  const res = await apiClient.get(`/meta/picker/${hdrId}`)
  return PickerMetaSchema.parse(res.data)
}

export interface NormalizedPickerRows {
  items: Array<Record<string, any>>
  pageSize: number
  hasMore: boolean
  nextCursor: string | null
}

export async function getPickerRows(
  hdrId: number,
  params: { q?: string; cursor?: string | null; pageSize?: number }
): Promise<NormalizedPickerRows> {
  const res = await apiClient.get(`/pickers/${hdrId}/rows`, { params })
  const parsed = PickerRowsSchema.parse(res.data)
  if (Array.isArray(parsed)) {
    return { items: parsed, pageSize: parsed.length, hasMore: false, nextCursor: null }
  }
  return {
    items: parsed.items ?? [],
    pageSize: parsed.pageSize ?? 50,
    hasMore: parsed.hasMore ?? false,
    nextCursor: parsed.nextCursor ?? null,
  }
}
