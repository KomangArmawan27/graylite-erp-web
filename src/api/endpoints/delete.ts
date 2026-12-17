import { apiClient } from '../client'
import {
  BrowserDeleteResponseSchema,
  FormDeleteResponseSchema,
  type BrowserDeleteResponse,
  type FormDeleteResponse,
} from '../schemas/delete'

export async function deleteBrowserRow(
  hdrId: number,
  rowId: string | number
): Promise<BrowserDeleteResponse> {
  const res = await apiClient.delete(`/browsers/${hdrId}/rows/${encodeURIComponent(String(rowId))}`)
  return BrowserDeleteResponseSchema.parse(res.data)
}

export async function deleteFormRecord(
  hdrId: number,
  recordId: string | number
): Promise<FormDeleteResponse> {
  const res = await apiClient.delete(
    `/forms/${hdrId}/records/${encodeURIComponent(String(recordId))}`
  )
  return FormDeleteResponseSchema.parse(res.data)
}
