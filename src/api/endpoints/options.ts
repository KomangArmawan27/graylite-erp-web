import { z } from 'zod'
import { apiClient } from '../client'

const OptionItemSchema = z
  .object({
    value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    label: z.string(),
  })
  .passthrough()

const OptionsResponseSchema = z.union([
  z.array(OptionItemSchema),
  z
    .object({
      items: z.array(OptionItemSchema),
    })
    .passthrough(),
])

export interface FieldOption {
  value: string | number | boolean | null
  label: string
}

export async function getFieldOptions(hdrId: number, fieldName: string): Promise<FieldOption[]> {
  const res = await apiClient.get(`/forms/${hdrId}/fields/${encodeURIComponent(fieldName)}/options`)
  const parsed = OptionsResponseSchema.parse(res.data)
  return Array.isArray(parsed) ? parsed : parsed.items
}
