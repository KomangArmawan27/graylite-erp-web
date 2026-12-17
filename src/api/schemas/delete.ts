import { z } from 'zod'

export const BrowserDeleteResponseSchema = z
  .object({
    rowId: z.union([z.string(), z.number()]),
    recordId: z.union([z.string(), z.number()]),
    detailHdrId: z.number(),
    deleted: z.literal(true),
  })
  .passthrough()

export const FormDeleteResponseSchema = z
  .object({
    recordId: z.union([z.string(), z.number()]),
    deleted: z.literal(true),
  })
  .passthrough()

export type BrowserDeleteResponse = z.infer<typeof BrowserDeleteResponseSchema>
export type FormDeleteResponse = z.infer<typeof FormDeleteResponseSchema>
