import { z } from 'zod'

export const MenuItemSchema = z.object({
  hdrId: z.number(),
  code: z.string(),
  caption: z.string(),
  type: z.string(),
  module: z.string(),
  group: z.string().nullable(),
  detailHdrId: z.number().nullable(),
}).passthrough()

export const MenuResponseSchema = z.object({
  count: z.number(),
  items: z.array(MenuItemSchema),
}).passthrough()

export type MenuItem = z.infer<typeof MenuItemSchema>
export type MenuResponse = z.infer<typeof MenuResponseSchema>
