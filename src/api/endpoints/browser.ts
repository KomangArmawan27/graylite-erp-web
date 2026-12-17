import { apiClient } from '../client'
import { BrowserMetaSchema, BrowserRowsSchema, type BrowserMeta, type BrowserRows } from '../schemas/browser'

export async function getBrowserMeta(hdrId: number): Promise<BrowserMeta> {
  const res = await apiClient.get(`/meta/browser/${hdrId}`)
  return BrowserMetaSchema.parse(res.data)
}

export async function getBrowserRows(
  hdrId: number,
  params: {
    pageSize?: number
    cursor?: string | null
    q?: string
    sort?: string
    [key: string]: unknown
  }
): Promise<BrowserRows> {
  const res = await apiClient.get(`/browsers/${hdrId}/rows`, { params })
  return BrowserRowsSchema.parse(res.data)
}
