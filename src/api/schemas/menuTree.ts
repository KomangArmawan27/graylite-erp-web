import { z } from 'zod'

export const MenuNodeSchema: z.ZodType<any> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      id: z.number(),
      type: z.literal('folder'),
      caption: z.string(),
      title: z.string().nullable().optional(),
      iconKey: z.string().nullable().optional(),
      shortcut: z.string().nullable().optional(),
      children: z.array(MenuNodeSchema),
    }).passthrough(),
    z.object({
      id: z.number(),
      type: z.literal('screen'),
      caption: z.string(),
      title: z.string().nullable().optional(),
      iconKey: z.string().nullable().optional(),
      shortcut: z.string().nullable().optional(),
      command: z.string().optional(),
      hdrId: z.number().nullable().optional(),
      screenType: z.string().nullable().optional(),
      detailHdrId: z.number().nullable().optional(),
      supported: z.boolean(),
      reason: z.string().nullable().optional(),
    }).passthrough(),
    z.object({
      id: z.number(),
      type: z.literal('separator'),
      caption: z.string().optional(),
    }).passthrough(),
  ])
)

export const MenuTreeResponseSchema = z.object({
  source: z.string(),
  count: z.number(),
  items: z.array(MenuNodeSchema),
}).passthrough()

export type MenuTreeResponse = z.infer<typeof MenuTreeResponseSchema>
export type MenuNode = z.infer<typeof MenuNodeSchema>
