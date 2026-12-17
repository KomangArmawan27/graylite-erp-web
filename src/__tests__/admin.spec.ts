import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import AdminPage from '../features/admin/AdminPage.vue'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import * as adminApi from '../api/endpoints/admin'

describe('Phase 5: Admin Diagnostics Page (/admin)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('blocks non-Admin users without calling admin endpoints', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.user = { id: 2, login: 'staff', roles: ['General'] }

    const lintSpy = vi.spyOn(adminApi, 'getAdminLint')
    const metricsSpy = vi.spyOn(adminApi, 'getAdminMetrics')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    const wrapper = mount(AdminPage, {
      global: { plugins: [pinia, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()

    expect(lintSpy).not.toHaveBeenCalled()
    expect(metricsSpy).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('You do not have permission')
  })

  it('renders health, metrics, pools, lint filter, and refreshes backend cache for Admin users', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const authStore = useAuthStore(pinia)
    authStore.user = { id: 1, login: 'admin', roles: ['Admin'] }

    vi.spyOn(adminApi, 'getHealthDb').mockResolvedValue({ status: 'ok', database: 'connected' })
    vi.spyOn(adminApi, 'getAdminMetrics').mockResolvedValue({
      windowSize: 240,
      slowQueries: 2,
      statusCounts: { '200': 210 },
      cache: { 'meta.screen_single': { hits: 90, misses: 10 } },
      routes: {
        'GET /v1/fast': { count: 10, p50Ms: 5, p95Ms: 12, dbP95Ms: 8 },
        'GET /v1/slow': { count: 42, p50Ms: 145, p95Ms: 410.8, dbP95Ms: 398.1 },
      },
      pools: { read: 'Pool size: 5', write: 'Pool size: 5' },
    })
    vi.spyOn(adminApi, 'getAdminLint').mockResolvedValue({
      reports: [
        { level: 'warning', message: 'Multi-statement TVF detected' },
        { level: 'error', message: 'Orphan screen node' },
      ],
    })
    const refreshSpy = vi.spyOn(adminApi, 'refreshAdminCache').mockResolvedValue({
      ok: true,
      message: 'Cache cleared',
      cachesCleared: 11,
    })

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    const wrapper = mount(AdminPage, {
      global: { plugins: [pinia, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()
    await nextTick()

    const text = wrapper.text()
    expect(text).toContain('DB Connected')
    expect(text).toContain('90%')
    expect(text).toContain('Multi-statement TVF detected')
    expect(text).toContain('Orphan screen node')

    // Routes table sorted by p95Ms desc -> /v1/slow appears before /v1/fast
    const routeCells = wrapper.findAll('tbody td:first-child').map((td) => td.text())
    expect(routeCells).toEqual(['GET /v1/slow', 'GET /v1/fast'])

    // Filter linter to error only
    const errFilterBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'error')
    await errFilterBtn!.trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('Orphan screen node')
    expect(wrapper.text()).not.toContain('Multi-statement TVF detected')

    // Click Refresh Config Cache
    const cacheBtn = wrapper.findAll('button').find((b) => b.text().includes('Refresh Config Cache'))
    await cacheBtn!.trigger('click')
    await flushPromises()

    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['menu'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['meta'] })
    const uiStore = useUiStore(pinia)
    expect(uiStore.toasts?.some((t) => t.message.includes('Cleared 11 backend caches'))).toBe(true)
  })
})
