import { z } from 'zod'
import { ColumnSchema } from './browser'

export const GridVariableSchema = z.object({
  name: z.string(),
  kind: z.string().optional(),
  aggregate: z.string().optional(),
  column: z.string().optional(),
  from: z.string().optional(),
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
