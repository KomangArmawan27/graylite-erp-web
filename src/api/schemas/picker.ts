import { z } from 'zod'
import { ColumnSchema } from './browser'

export const PickerMetaSchema = z.object({
  hdrId: z.number(),
  caption: z.string(),
  columns: z.array(ColumnSchema),
  rowKey: z.string().optional(),
}).passthrough()

export const PickerRowsSchema = z.object({
  items: z.array(z.record(z.string(), z.any())).optional(),
  pageSize: z.number().optional(),
  hasMore: z.boolean().optional(),
  nextCursor: z.string().nullable().optional(),
}).passthrough().or(z.array(z.record(z.string(), z.any())))

export type PickerMeta = z.infer<typeof PickerMetaSchema>
export type PickerRows = z.infer<typeof PickerRowsSchema>
