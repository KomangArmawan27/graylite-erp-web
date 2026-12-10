import { apiClient } from '../client'
import { LoginResponseSchema, type LoginRequest, type LoginResponse } from '../schemas/auth'

export async function login(credentials: LoginRequest): Promise<LoginResponse> {
  const res = await apiClient.post('/auth/login', credentials)
  return LoginResponseSchema.parse(res.data)
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout')
}

export async function getCurrentUser() {
  const res = await apiClient.get('/me')
  return res.data
}
