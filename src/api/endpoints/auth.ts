import { apiClient } from '../client'
import {
  LoginResponseSchema,
  MeResponseSchema,
  type LoginRequest,
  type LoginResponse,
  type MeResponse,
} from '../schemas/auth'

export async function login(credentials: LoginRequest): Promise<LoginResponse> {
  const res = await apiClient.post('/auth/login', credentials)
  return LoginResponseSchema.parse(res.data)
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout')
}

export async function getCurrentUser(): Promise<MeResponse> {
  const res = await apiClient.get('/auth/me')
  return MeResponseSchema.parse(res.data)
}
