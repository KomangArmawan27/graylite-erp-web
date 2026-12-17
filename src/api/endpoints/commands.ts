import { apiClient } from '../client'
import { CommandRunResponseSchema, type CommandRunResponse } from '../schemas/commands'

export async function runScreenCommand(
  hdrId: number,
  cmdId: number,
  values: Record<string, unknown>
): Promise<CommandRunResponse> {
  const res = await apiClient.post(`/screens/${hdrId}/commands/${cmdId}/run`, { values })
  return CommandRunResponseSchema.parse(res.data)
}
