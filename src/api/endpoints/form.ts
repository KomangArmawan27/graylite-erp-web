import { apiClient } from '../client'
import { FormMetaSchema, FormRecordSchema, type FormMeta, type FormRecord } from '../schemas/form'
import type { SavePayload } from '../../lib/payload'

export async function getFormMeta(hdrId: number): Promise<FormMeta> {
  const res = await apiClient.get(`/meta/form/${hdrId}`)
  return FormMetaSchema.parse(res.data)
}

export async function getNewFormRecord(hdrId: number): Promise<FormRecord> {
  const res = await apiClient.get(`/forms/${hdrId}/new`)
  return FormRecordSchema.parse(res.data)
}

export async function getFormRecord(hdrId: number, recordId: number): Promise<FormRecord> {
  const res = await apiClient.get(`/forms/${hdrId}/records/${recordId}`)
  return FormRecordSchema.parse(res.data)
}

export async function createFormRecord(
  hdrId: number,
  payload: SavePayload,
  idempotencyKey?: string
): Promise<FormRecord> {
  const headers: Record<string, string> = {}
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey
  }
  const res = await apiClient.post(`/forms/${hdrId}/records`, payload, { headers })
  return FormRecordSchema.parse(res.data)
}

export async function updateFormRecord(
  hdrId: number,
  recordId: number,
  payload: SavePayload,
  idempotencyKey?: string
): Promise<FormRecord> {
  const headers: Record<string, string> = {}
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey
  }
  const res = await apiClient.put(`/forms/${hdrId}/records/${recordId}`, payload, { headers })
  return FormRecordSchema.parse(res.data)
}
