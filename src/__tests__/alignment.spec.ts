import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { apiClient } from '../api/client'
import { tokenStore } from '../api/tokenStore'
import { useAuthStore } from '../stores/auth'
import { adaptFormMeta } from '../api/adapters/form'
import { adaptBrowserMeta } from '../api/adapters/browser'
import { BrowserMetaSchema } from '../api/schemas/browser'
import { getFieldOptions, normalizeOptionRows } from '../api/endpoints/options'
import { getPickerRows } from '../api/endpoints/picker'
import { FlowTransitionResponseSchema } from '../api/schemas/flow'
import { ApiError } from '../api/errors'

describe('Phase 1 (A1-A6) Live Backend Contract Alignment', () => {
  let originalAdapter: AxiosAdapter | undefined

  beforeEach(() => {
    originalAdapter = apiClient.defaults.adapter as AxiosAdapter | undefined
    tokenStore.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter
    tokenStore.clear()
    vi.restoreAllMocks()
  })

  it('A1: bootstrapSession rotates refreshToken and calls GET /auth/me without requiring name', async () => {
    tokenStore.setRefreshToken('initial_refresh')
    const calledUrls: string[] = []

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      calledUrls.push(String(config.url))
      if (config.url === '/auth/refresh') {
        return {
          data: { accessToken: 'new_access', refreshToken: 'rotated_refresh' },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      if (config.url === '/auth/me') {
        return {
          data: {
            id: 29,
            login: 'komang',
            roles: ['General'],
            ccId: 1,
            divId: null,
            wareId: 1,
            sid: '83cde687-af3c-4768-8570-1424f0686d39',
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      throw new Error(`Unexpected URL ${config.url}`)
    }

    const authStore = useAuthStore()
    const ok = await authStore.bootstrapSession()

    expect(ok).toBe(true)
    expect(calledUrls).toEqual(['/auth/refresh', '/auth/me'])
    expect(tokenStore.getRefreshToken()).toBe('rotated_refresh')
    expect(authStore.user?.login).toBe('komang')
    expect(authStore.user?.name).toBeUndefined()
    expect(authStore.user?.roles).toEqual(['General'])
  })

  it('A2: adaptFormMeta reads tabs[].name when caption is absent', () => {
    const adapted = adaptFormMeta({
      hdrId: 129,
      caption: 'Sales Order',
      schemaVersion: 'v1',
      idField: 'doc_id',
      tabs: [{ name: 'Header Details', fields: [] }],
    })
    expect(adapted.tabs[0]?.caption).toBe('Header Details')
  })

  it('A3: getFieldOptions normalizes { options: [{ id, name }] } and forwards non-_ params', async () => {
    let capturedParams: Record<string, unknown> | undefined
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedParams = config.params as Record<string, unknown>
      return {
        data: { options: [{ id: 1, name: 'Cash' }, { id: 2, name: 'Credit' }] },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }

    const opts = await getFieldOptions(129, 'pay_term', { WareID: 1, _internal: 'skip' })
    expect(opts).toEqual([
      { value: 1, label: 'Cash' },
      { value: 2, label: 'Credit' },
    ])
    expect(capturedParams).toEqual({ WareID: 1 })
    expect(normalizeOptionRows([{ code: 'ONLY_COL' }])).toEqual([
      { value: 'ONLY_COL', label: 'ONLY_COL' },
    ])
  })

  it('A4: getPickerRows sends 1-based page, clamps pageSize <= 100, and derives hasMore', async () => {
    let capturedParams: Record<string, unknown> | undefined
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedParams = config.params as Record<string, unknown>
      return {
        data: { items: [{ item_id: 10 }, { item_id: 11 }] },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }

    const res1 = await getPickerRows(804, { page: 2, pageSize: 250, WareID: 1 })
    expect(capturedParams).toEqual({ page: 2, pageSize: 100, WareID: 1 })
    expect(res1.hasMore).toBe(false)

    const res2 = await getPickerRows(804, { page: 1, pageSize: 2 })
    expect(res2.hasMore).toBe(true)
  })

  it('A5: FlowTransitionResponseSchema accepts 200 OK payload without status field', () => {
    const parsed = FlowTransitionResponseSchema.parse({
      flowId: 5064600,
      from: 0,
      to: 1,
      docNo: 'SO-2026-225',
      record: { header: { doc_id: 225 }, grids: {}, schemaVersion: 'v1' },
    })
    expect(parsed.flowId).toBe(5064600)
    expect(parsed.docNo).toBe('SO-2026-225')
    expect(parsed.status).toBeUndefined()
  })

  it('A6: ApiError handles live top-level and detail error codes', () => {
    expect(new ApiError(409, 'in_progress', 'Busy').isInProgress).toBe(true)
    expect(new ApiError(409, 'key_reused', 'Reused').isKeyReused).toBe(true)
    expect(new ApiError(409, 'stale_state', 'Stale').isStaleState).toBe(true)
    expect(new ApiError(404, 'flow_not_supported', 'None').isFlowNotSupported).toBe(true)
    expect(new ApiError(403, 'writes_disabled', 'Off').isWritesDisabled).toBe(true)
    expect(new ApiError(403, 'role_not_allowed', 'No').isRoleNotAllowed).toBe(true)
    expect(new ApiError(403, 'transition_not_allowed', 'No').userMessage).toContain('not allowed')
    expect(
      new ApiError(403, 'forbidden', 'No', undefined, [{ code: 'grid_readonly', problem: '' }]).userMessage
    ).toContain('Line items')
    expect(
      new ApiError(422, 'validation_failed', 'Bad', 'req-1', [{ code: 'unknown_field', problem: '' }]).userMessage
    ).toContain('reload')
  })

  it('accepts live browser 141 numeric filter default (0) and preserves string/boolean/expression defaults', () => {
    const parsed = BrowserMetaSchema.parse({
      hdrId: 141,
      code: 'Browser.Inventory.Item.Database',
      caption: 'Inventory',
      schemaVersion: 'a0915f97',
      rowKey: 'item_id',
      dateColumn: 'date',
      detailCode: 'Form.Inventory.Item.Database',
      detailHdrId: 142,
      canAdd: true,
      canRemove: true,
      style: 'Fit',
      columns: [
        { name: 'item_id', caption: 'Item Id', widget: 'text', type: 'integer', hidden: true, scale: 0, width: 70 },
        { name: 'item_no', caption: 'No', widget: 'text', type: 'text', hidden: false, scale: 0, width: 100 },
        { name: 'item_name', caption: 'Name', widget: 'text', type: 'text', hidden: false, scale: 0, width: 200 },
      ],
      filters: [
        { name: 'WareID', label: 'Warehouse', type: 'number', default: 0, required: true, hidden: false },
        { name: 'Currency', label: 'Currency', type: 'text', default: 'IDR', required: false, hidden: false },
        { name: 'OnlyActive', label: 'Active', type: 'boolean', default: false, required: false, hidden: false },
        { name: 'FromDate', label: 'From', type: 'date', default: null, defaultExpression: 'FDOM(TODAY())', required: false, hidden: false },
      ],
      layout: {
        title: 'item_no',
        date: '',
        subtitle: 'item_name',
        badge: [],
        metrics: [],
        details: [],
      },
      commands: [],
    })

    const adapted = adaptBrowserMeta(parsed)
    expect(adapted.filters[0]?.default).toBe('0')
    expect(adapted.filters[1]?.default).toBe('IDR')
    expect(adapted.filters[2]?.default).toBe('false')
    expect(adapted.filters[3]?.default).toMatch(/^\d{4}-\d{2}-01$/)
  })
})
