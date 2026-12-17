import { z } from 'zod'
import { GridMetaSchema } from './grid'
import { CommandMetaSchema } from './commands'

export const FieldSchema = z
  .object({
    name: z.string().optional().default(''),
    caption: z.string().optional().default(''),
    widget: z.string().optional(),
    type: z.string().optional().default('text'),
    dataType: z.string().optional(),
    hidden: z.boolean().or(z.literal('')).nullable().optional(),
    readonly: z.boolean().or(z.literal('')).nullable().optional(),
    update: z.boolean().or(z.literal('')).nullable().optional(),
    inlineWithPrevious: z.boolean().or(z.literal('')).nullable().optional(),
    isId: z.boolean().nullable().optional(),
    scale: z.number().optional(),
    width: z.number().optional(),
    pickerCode: z.string().nullable().optional(),
    pickerHdrId: z.number().nullable().optional(),
    gridCode: z.string().nullable().optional(),
    gridHdrId: z.number().nullable().optional(),
    saveWithForm: z.boolean().nullable().optional(),
    expression: z.string().nullable().optional(),
    text: z.string().nullable().optional(),
  })
  .passthrough()

export const TabSchema = z
  .object({
    name: z.string().optional(),
    caption: z.string().optional(),
    fields: z.array(FieldSchema),
  })
  .passthrough()

export const VariableSchema = z
  .object({
    name: z.string(),
    kind: z.string().nullable().optional(),
    gridHdrId: z.number().nullable().optional(),
    aggregate: z.string().nullable().optional(),
    column: z.string().nullable().optional(),
    from: z.string().nullable().optional(),
  })
  .passthrough()

export const FormMetaSchema = z
  .object({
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
    commands: z.array(CommandMetaSchema).optional(),
  })
  .passthrough()

export const FormRecordSchema = z
  .object({
    header: z.record(z.string(), z.any()),
    grids: z.record(
      z.string(),
      z
        .object({
          rows: z.array(z.record(z.string(), z.any())),
          deleted: z.array(z.number()).optional(),
        })
        .passthrough()
    ),
    schemaVersion: z.string(),
  })
  .passthrough()

export type FieldType = z.infer<typeof FieldSchema>
export type FormMeta = z.infer<typeof FormMetaSchema>
export type FormRecord = z.infer<typeof FormRecordSchema>
