import { z } from 'zod'
import { CommandMetaSchema } from './commands'

export const ColumnSchema = z
  .object({
    name: z.string(),
    caption: z.string().optional().default(''),
    widget: z.string().optional(),
    type: z.string().optional().default('text'),
    hidden: z.boolean().or(z.literal('')).nullable().optional(),
    readonly: z.boolean().or(z.literal('')).nullable().optional(),
    update: z.boolean().or(z.literal('')).nullable().optional(),
    scale: z.number().optional(),
    width: z.number().optional(),
    pickerHdrId: z.number().nullable().optional(),
    pickerCode: z.string().nullable().optional(),
    expression: z.string().nullable().optional(),
  })
  .passthrough()

export const FilterSchema = z
  .object({
    name: z.string(),
    label: z.string(),
    type: z.string(),
    default: z.union([z.string(), z.number(), z.boolean()]).nullable().optional(),
    defaultExpression: z.string().nullable().optional(),
    required: z.boolean().optional(),
    hidden: z.boolean().or(z.literal('')).nullable().optional(),
  })
  .passthrough()

export const LayoutSchema = z
  .object({
    title: z.string().nullable().optional(),
    date: z.string().nullable().optional(),
    subtitle: z.string().nullable().optional(),
    badge: z.array(z.string()).optional(),
    metrics: z.array(z.string()).optional(),
    details: z.array(z.string()).optional(),
  })
  .passthrough()

export const BrowserMetaSchema = z
  .object({
    hdrId: z.number(),
    caption: z.string(),
    schemaVersion: z.string(),
    rowKey: z.string(),
    dateColumn: z.string().nullable().optional(),
    detailHdrId: z.number().nullable().optional(),
    canAdd: z.boolean().optional(),
    canRemove: z.boolean().optional(),
    columns: z.array(ColumnSchema),
    filters: z.array(FilterSchema).optional(),
    layout: LayoutSchema.nullable().optional(),
    commands: z.array(CommandMetaSchema).optional(),
  })
  .passthrough()

export const BrowserRowsSchema = z
  .object({
    items: z.array(z.record(z.string(), z.any())),
    pageSize: z.number(),
    hasMore: z.boolean(),
    nextCursor: z.string().nullable(),
    total: z.number().nullable().optional(),
  })
  .passthrough()

export type ColumnMeta = z.infer<typeof ColumnSchema>
export type FilterMeta = z.infer<typeof FilterSchema>
export type LayoutMeta = z.infer<typeof LayoutSchema>
export type BrowserMeta = z.infer<typeof BrowserMetaSchema>
export type BrowserRows = z.infer<typeof BrowserRowsSchema>
