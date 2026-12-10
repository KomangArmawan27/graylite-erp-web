import { z } from 'zod'

export const ColumnSchema = z.object({
  name: z.string(),
  caption: z.string(),
  widget: z.string().optional(),
  type: z.string(),
  hidden: z.boolean().or(z.literal('')).optional(),
  scale: z.number().optional(),
  width: z.number().optional(),
}).passthrough()

export const FilterSchema = z.object({
  name: z.string(),
  label: z.string(),
  type: z.string(),
  default: z.string().nullable().optional(),
  required: z.boolean().optional(),
  hidden: z.boolean().or(z.literal('')).optional(),
}).passthrough()

export const LayoutSchema = z.object({
  title: z.string().optional(),
  date: z.string().optional(),
  subtitle: z.string().optional(),
  badge: z.array(z.string()).optional(),
  metrics: z.array(z.string()).optional(),
  details: z.array(z.string()).optional(),
}).passthrough()

export const BrowserMetaSchema = z.object({
  hdrId: z.number(),
  caption: z.string(),
  schemaVersion: z.string(),
  rowKey: z.string(),
  dateColumn: z.string(),
  detailHdrId: z.number().nullable(),
  canAdd: z.boolean().optional(),
  canRemove: z.boolean().optional(),
  columns: z.array(ColumnSchema),
  filters: z.array(FilterSchema).optional(),
  layout: LayoutSchema.optional(),
  commands: z.array(z.any()).optional(),
}).passthrough()

export const BrowserRowsSchema = z.object({
  items: z.array(z.record(z.string(), z.any())),
  pageSize: z.number(),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
}).passthrough()

export type BrowserMeta = z.infer<typeof BrowserMetaSchema>
export type BrowserRows = z.infer<typeof BrowserRowsSchema>
