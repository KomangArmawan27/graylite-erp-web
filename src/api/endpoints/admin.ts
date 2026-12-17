import { apiClient } from '../client'
import {
  AdminLintResponseSchema,
  AdminMetricsResponseSchema,
  AdminCacheRefreshResponseSchema,
  HealthDbResponseSchema,
  type AdminLintResponse,
  type AdminMetricsResponse,
  type AdminCacheRefreshResponse,
  type HealthDbResponse,
} from '../schemas/admin'

export async function getAdminLint(): Promise<AdminLintResponse> {
  const res = await apiClient.get('/admin/lint')
  return AdminLintResponseSchema.parse(res.data)
}

export async function getAdminMetrics(): Promise<AdminMetricsResponse> {
  const res = await apiClient.get('/admin/metrics')
  return AdminMetricsResponseSchema.parse(res.data)
}

export async function refreshAdminCache(): Promise<AdminCacheRefreshResponse> {
  const res = await apiClient.post('/admin/cache/refresh')
  return AdminCacheRefreshResponseSchema.parse(res.data)
}

export async function getHealthDb(): Promise<HealthDbResponse> {
  // Mounted at root `/health/db` (NOT `/v1/health/db`)
  const res = await apiClient.get('/health/db', { baseURL: '' })
  return HealthDbResponseSchema.parse(res.data)
}
