import axios, { type AxiosRequestConfig, type AxiosError } from 'axios'
import { tokenStore } from './tokenStore'
import { ApiError } from './errors'
import { RefreshResponseSchema } from './schemas/auth'
import type { ErrorEnvelope } from './schemas/errors'

interface InternalAxiosConfig extends AxiosRequestConfig {
  _retry?: boolean
  _skipAuthRefresh?: boolean
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/v1',
  timeout: 30000,
})

let refreshPromise: Promise<string> | null = null
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

function handleUnauthorized() {
  tokenStore.clear()
  if (unauthorizedHandler) {
    unauthorizedHandler()
  }
}

export async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise
  }

  const refreshToken = tokenStore.getRefreshToken()
  if (!refreshToken) {
    throw new ApiError(401, 'unauthorized', 'Session expired')
  }

  refreshPromise = (async () => {
    try {
      const config: InternalAxiosConfig = { _skipAuthRefresh: true }
      const response = await apiClient.post('/auth/refresh', { refreshToken }, config)
      const parsed = RefreshResponseSchema.parse(response.data)

      tokenStore.setAccessToken(parsed.accessToken)
      if (parsed.refreshToken) {
        tokenStore.setRefreshToken(parsed.refreshToken)
      }
      return parsed.accessToken
    } catch (err) {
      if (err instanceof ApiError) {
        throw err
      }
      throw new ApiError(401, 'unauthorized', 'Session expired')
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

apiClient.interceptors.request.use(
  (config) => {
    const internalConfig = config as InternalAxiosConfig
    if (!internalConfig._skipAuthRefresh) {
      const token = tokenStore.getAccessToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => {
    if (import.meta.env.DEV) {
      const timing = response.headers?.['server-timing'] as string | undefined
      if (timing) {
        console.debug(`[API ${response.config.method?.toUpperCase()} ${response.config.url}] Server-Timing: ${timing}`)
      }
    }
    return response
  },
  async (error: AxiosError) => {
    const originalRequest = (error.config ?? {}) as InternalAxiosConfig

    if (!error.response) {
      throw new ApiError(
        0,
        error.code === 'ECONNABORTED' ? 'timeout' : 'network_error',
        error.message || 'Network error'
      )
    }

    const status = error.response.status
    const headerRequestId = error.response.headers?.['x-request-id'] as string | undefined
    const data = error.response.data as Partial<ErrorEnvelope> | undefined

    const requestId = data?.error?.requestId ?? headerRequestId
    const errorCode =
      data?.error?.code ??
      (status === 401
        ? 'unauthorized'
        : status === 403
          ? 'forbidden'
          : status === 404
            ? 'not_found'
            : 'internal_error')
    const errorMessage = data?.error?.message ?? error.message
    const errorDetails = data?.error?.details ?? []

    if (status === 401 && !originalRequest._retry && !originalRequest._skipAuthRefresh) {
      const refreshToken = tokenStore.getRefreshToken()
      if (!refreshToken) {
        handleUnauthorized()
        return Promise.reject(new ApiError(status, errorCode, errorMessage, requestId, errorDetails))
      }

      originalRequest._retry = true
      try {
        const newAccessToken = await refreshAccessToken()
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${newAccessToken}`,
        }
        return apiClient(originalRequest)
      } catch {
        handleUnauthorized()
        return Promise.reject(new ApiError(401, 'unauthorized', 'Session expired', requestId))
      }
    }

    throw new ApiError(status, errorCode, errorMessage, requestId, errorDetails)
  }
)
