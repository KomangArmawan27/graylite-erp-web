import { z } from 'zod'
import { ColumnSchema } from './browser'
import { GridMetaSchema } from './grid'

export const FieldSchema = ColumnSchema.extend({
  readonly: z.boolean().or(z.literal('')).optional(),
  update: z.boolean().optional(),
  inlineWithPrevious: z.boolean().or(z.literal('')).optional(),
  isId: z.boolean().optional(),
  pickerCode: z.string().optional(),
  pickerHdrId: z.number().optional(),
  gridCode: z.string().optional(),
  gridHdrId: z.number().optional(),
  saveWithForm: z.boolean().optional(),
  expression: z.string().optional(),
  text: z.string().optional(),
  dataType: z.string().optional(),
}).passthrough()

export const TabSchema = z.object({
  caption: z.string().optional(),
  fields: z.array(FieldSchema),
}).passthrough()

export const VariableSchema = z.object({
  name: z.string(),
  kind: z.string().nullable().optional(),
  gridHdrId: z.number().nullable().optional(),
  aggregate: z.string().nullable().optional(),
  column: z.string().nullable().optional(),
  from: z.string().nullable().optional(),
}).passthrough()

export const FormMetaSchema = z.object({
  hdrId: z.number(),
  caption: z.string(),
  schemaVersion: z.string(),
  idField: z.string(),
  titleFields: z.array(z.string()).optional(),
  docHeader: z.boolean().or(z.string()).or(z.literal('')).nullable().optional(),
  canSave: z.boolean().or(z.string()).or(z.literal('')).nullable().optional(),
  journalView: z.boolean().or(z.string()).or(z.literal('')).nullable().optional(),
  tabs: z.array(TabSchema),
  variables: z.array(VariableSchema).optional(),
  grids: z.record(z.string(), GridMetaSchema).optional(),
  commands: z.array(z.any()).optional(),
}).passthrough()

export const FormRecordSchema = z.object({
  header: z.record(z.string(), z.any()),
  grids: z.record(
    z.string(),
    z.object({
      rows: z.array(z.record(z.string(), z.any())),
      deleted: z.array(z.number()).optional(),
    }).passthrough()
  ),
  schemaVersion: z.string(),
}).passthrough()

export type FieldType = z.infer<typeof FieldSchema>
export type FormMeta = z.infer<typeof FormMetaSchema>
export type FormRecord = z.infer<typeof FormRecordSchema>
