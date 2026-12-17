import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { apiClient, setUnauthorizedHandler } from '../api/client'
import { tokenStore } from '../api/tokenStore'
import { ApiError } from '../api/errors'

describe('API client 401 single-flight refresh', () => {
  let originalAdapter: AxiosAdapter | undefined

  beforeEach(() => {
    originalAdapter = apiClient.defaults.adapter as AxiosAdapter | undefined
    tokenStore.clear()
    setUnauthorizedHandler(null)
  })

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter
    tokenStore.clear()
    setUnauthorizedHandler(null)
  })

  it('triggers only one refresh call for concurrent 401 responses and retries both requests', async () => {
    tokenStore.setAccessToken('expired_token')
    tokenStore.setRefreshToken('valid_refresh')

    let refreshCalls = 0
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/refresh') {
        refreshCalls++
        await new Promise((r) => setTimeout(r, 20))
        return {
          data: { accessToken: 'fresh_token', refreshToken: 'fresh_refresh' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }

      if (config.headers.Authorization === 'Bearer expired_token') {
        const err = Object.assign(new Error('Unauthorized'), {
          config,
          response: {
            status: 401,
            data: { error: { code: 'unauthorized', message: 'Expired', requestId: 'req-401' } },
            headers: { 'x-request-id': 'req-401' },
          },
        })
        throw err
      }

      return {
        data: { ok: true, url: config.url, auth: config.headers.Authorization },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }

    const [r1, r2] = await Promise.all([apiClient.get('/a'), apiClient.get('/b')])
    expect(refreshCalls).toBe(1)
    expect(r1.data).toEqual({ ok: true, url: '/a', auth: 'Bearer fresh_token' })
    expect(r2.data).toEqual({ ok: true, url: '/b', auth: 'Bearer fresh_token' })
    expect(tokenStore.getAccessToken()).toBe('fresh_token')
    expect(tokenStore.getRefreshToken()).toBe('fresh_refresh')
  })

  it('rejects all waiting requests and invokes unauthorized handler when refresh fails', async () => {
    tokenStore.setAccessToken('expired_token')
    tokenStore.setRefreshToken('bad_refresh')

    const onUnauthorized = vi.fn<() => void>()
    setUnauthorizedHandler(onUnauthorized)

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const err = Object.assign(new Error('Unauthorized'), {
        config,
        response: {
          status: 401,
          data: { error: { code: 'unauthorized', message: 'Invalid token' } },
          headers: { 'x-request-id': 'req-fail' },
        },
      })
      throw err
    }

    const results = await Promise.allSettled([apiClient.get('/a'), apiClient.get('/b')])
    expect(results[0]?.status).toBe('rejected')
    expect(results[1]?.status).toBe('rejected')
    const firstRejected = results[0] as PromiseRejectedResult
    expect(firstRejected.reason).toBeInstanceOf(ApiError)
    expect((firstRejected.reason as ApiError).code).toBe('unauthorized')
    expect(tokenStore.getAccessToken()).toBeNull()
    expect(tokenStore.getRefreshToken()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalled()
  })
})
