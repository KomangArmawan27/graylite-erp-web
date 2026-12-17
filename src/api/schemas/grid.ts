import { z } from 'zod'
import { ColumnSchema } from './browser'

export const GridVariableSchema = z
  .object({
    name: z.string(),
    kind: z.string().nullable().optional(),
    aggregate: z.string().nullable().optional(),
    column: z.string().nullable().optional(),
    from: z.string().nullable().optional(),
  })
  .passthrough()

export const GridMetaSchema = z
  .object({
    hdrId: z.number(),
    caption: z.string(),
    rowKey: z.string(),
    parentField: z.string().nullable().optional(),
    rowNumberField: z.string().nullable().optional(),
    canAddRemove: z.boolean().or(z.literal('')).nullable().optional(),
    saveWithForm: z.boolean().or(z.literal('')).nullable().optional(),
    columns: z.array(ColumnSchema),
    variables: z.array(GridVariableSchema).optional(),
  })
  .passthrough()

export type GridVariable = z.infer<typeof GridVariableSchema>
export type GridMeta = z.infer<typeof GridMetaSchema>
