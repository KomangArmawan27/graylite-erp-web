import axios, { type AxiosRequestConfig, type AxiosError } from 'axios'
import { tokenStore } from './tokenStore'
import { ApiError } from './errors'
import type { ErrorEnvelope } from './schemas/errors'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/v1',
  timeout: 30000,
})

let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb)
}

function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token))
  refreshSubscribers = []
}

apiClient.interceptors.request.use(
  (config) => {
    const token = tokenStore.getAccessToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean }

    if (!error.response) {
      throw new ApiError(0, error.code === 'ECONNABORTED' ? 'timeout' : 'network_error', error.message)
    }

    const status = error.response.status
    const requestId = error.response.headers['x-request-id'] as string | undefined
    const data = error.response.data as ErrorEnvelope | any

    const errorCode = data?.error?.code ?? (status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : status === 404 ? 'not_found' : 'internal_error')
    const errorMessage = data?.error?.message ?? error.message
    const errorDetails = data?.error?.details ?? []

    if (status === 401 && !originalRequest._retry) {
      const refreshToken = tokenStore.getRefreshToken()
      if (!refreshToken) {
        tokenStore.clear()
        window.location.href = '/login'
        return Promise.reject(new ApiError(status, errorCode, errorMessage, requestId, errorDetails))
      }

      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribeTokenRefresh((token: string) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`
            }
            resolve(apiClient(originalRequest))
          })
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const response = await axios.post(`${import.meta.env.VITE_API_BASE ?? '/v1'}/auth/refresh`, {
          refreshToken,
        })
        const newAccessToken = response.data.accessToken
        const newRefreshToken = response.data.refreshToken

        tokenStore.setAccessToken(newAccessToken)
        if (newRefreshToken) {
          tokenStore.setRefreshToken(newRefreshToken)
        }

        isRefreshing = false
        onRefreshed(newAccessToken)

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        }
        return apiClient(originalRequest)
      } catch (refreshError) {
        isRefreshing = false
        tokenStore.clear()
        window.location.href = '/login'
        return Promise.reject(new ApiError(401, 'unauthorized', 'Session expired'))
      }
    }

    throw new ApiError(status, errorCode, errorMessage, requestId, errorDetails)
  }
)
