import { z } from 'zod'

export const CommandMetaSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    confirm: z.string().nullable().optional(),
    order: z.number().nullable().optional(),
  })
  .passthrough()

export const CommandActionSchema = z
  .object({
    type: z.string(),
    message: z.string().nullable().optional(),
  })
  .passthrough()

export const CommandRunResponseSchema = z
  .object({
    ok: z.boolean(),
    message: z.string().nullable().optional(),
    actions: z.array(CommandActionSchema).default([]),
    dropped: z.number().optional(),
  })
  .passthrough()

export type CommandMeta = z.infer<typeof CommandMetaSchema>
export type CommandAction = z.infer<typeof CommandActionSchema>
export type CommandRunResponse = z.infer<typeof CommandRunResponseSchema>
