import { apiClient } from '../client'
import {
  FlowResponseSchema,
  FlowTransitionResponseSchema,
  type FlowResponse,
  type FlowTransitionResponse,
} from '../schemas/flow'

export async function getRecordFlow(hdrId: number, recordId: number): Promise<FlowResponse> {
  const res = await apiClient.get(`/forms/${hdrId}/records/${recordId}/flow`)
  return FlowResponseSchema.parse(res.data)
}

export async function runFlowTransition(
  hdrId: number,
  recordId: number,
  payload: { from: number; to: number },
  idempotencyKey: string
): Promise<{ status: number; data: FlowTransitionResponse }> {
  const res = await apiClient.post(`/forms/${hdrId}/records/${recordId}/flow/transitions`, payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  return {
    status: res.status,
    data: FlowTransitionResponseSchema.parse(res.data),
  }
}
