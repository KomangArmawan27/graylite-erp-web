import { z } from 'zod'

export const LoginRequestSchema = z.object({
  login: z.string(),
  password: z.string(),
})

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  user: z.object({
    id: z.number(),
    login: z.string(),
    name: z.string(),
    roles: z.array(z.string()).optional(),
  }).passthrough(),
}).passthrough()

export const RefreshResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
}).passthrough()

export type LoginRequest = z.infer<typeof LoginRequestSchema>
export type LoginResponse = z.infer<typeof LoginResponseSchema>
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>
