import { z } from 'zod'
import { ColumnSchema } from './browser'

export const GridVariableSchema = z.object({
  name: z.string(),
  kind: z.string().nullable().optional(),
  aggregate: z.string().nullable().optional(),
  column: z.string().nullable().optional(),
  from: z.string().nullable().optional(),
}).passthrough()

export const GridMetaSchema = z.object({
  hdrId: z.number(),
  caption: z.string(),
  rowKey: z.string(),
  parentField: z.string().optional(),
  rowNumberField: z.string().optional(),
  canAddRemove: z.boolean().optional(),
  saveWithForm: z.boolean().optional(),
  columns: z.array(ColumnSchema),
  variables: z.array(GridVariableSchema).optional(),
}).passthrough()

export type GridMeta = z.infer<typeof GridMetaSchema>
