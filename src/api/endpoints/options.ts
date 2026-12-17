import { z } from 'zod'
import { apiClient } from '../client'

const RawOptionRowSchema = z.record(z.string(), z.unknown())

const OptionsResponseSchema = z.union([
  z.array(RawOptionRowSchema),
  z
    .object({
      options: z.array(RawOptionRowSchema),
    })
    .passthrough(),
  z
    .object({
      items: z.array(RawOptionRowSchema),
    })
    .passthrough(),
])

export interface FieldOption {
  value: string | number | boolean | null
  label: string
}

function toOptionPrimitive(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v
  return String(v)
}

export function normalizeOptionRows(rows: Array<Record<string, unknown>>): FieldOption[] {
  return rows.map((row) => {
    if ('value' in row && 'label' in row) {
      return {
        value: toOptionPrimitive(row.value),
        label: row.label == null ? '' : String(row.label),
      }
    }
    const keys = Object.keys(row)
    const firstKey = keys[0]
    const secondKey = keys[1] ?? firstKey
    const val = firstKey ? toOptionPrimitive(row[firstKey]) : null
    const rawLabel = secondKey ? row[secondKey] : ''
    return {
      value: val,
      label: rawLabel == null ? '' : String(rawLabel),
    }
  })
}

export async function getFieldOptions(
  hdrId: number,
  fieldName: string,
  contextParams?: Record<string, unknown>
): Promise<FieldOption[]> {
  const params: Record<string, unknown> = {}
  if (contextParams) {
    for (const [k, v] of Object.entries(contextParams)) {
      if (!k.startsWith('_') && v !== undefined && v !== null && v !== '') {
        params[k] = v
      }
    }
  }

  const res = await apiClient.get(
    `/forms/${hdrId}/fields/${encodeURIComponent(fieldName)}/options`,
    { params }
  )
  const parsed = OptionsResponseSchema.parse(res.data)
  const rawRows: Array<Record<string, unknown>> = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.options)
      ? parsed.options
      : Array.isArray(parsed.items)
        ? parsed.items
        : []
  return normalizeOptionRows(rawRows)
}
