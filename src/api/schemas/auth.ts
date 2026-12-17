import { z } from 'zod'

export const LoginRequestSchema = z.object({
  login: z.string(),
  password: z.string(),
})

export const MeResponseSchema = z
  .object({
    id: z.number(),
    login: z.string(),
    name: z.string().optional(),
    roles: z.array(z.string()).optional(),
    ccId: z.number().nullable().optional(),
    divId: z.number().nullable().optional(),
    wareId: z.number().nullable().optional(),
    sid: z.string().optional(),
  })
  .passthrough()

export const LoginResponseSchema = z
  .object({
    accessToken: z.string(),
    refreshToken: z.string().optional(),
    user: MeResponseSchema,
  })
  .passthrough()

export const RefreshResponseSchema = z
  .object({
    accessToken: z.string(),
    refreshToken: z.string().optional(),
  })
  .passthrough()

export type LoginRequest = z.infer<typeof LoginRequestSchema>
export type MeResponse = z.infer<typeof MeResponseSchema>
export type LoginResponse = z.infer<typeof LoginResponseSchema>
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>
