import { z } from 'zod'

export const ErrorDetailSchema = z.object({
  path: z.string().optional(),
  field: z.string().optional(),
  code: z.string(),
  problem: z.string(),
}).passthrough()

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.array(ErrorDetailSchema).optional(),
  }),
})

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>
export type ErrorDetail = z.infer<typeof ErrorDetailSchema>
