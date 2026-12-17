import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import BrowserView from '../features/browser/BrowserView.vue'
import FormView from '../features/form/FormView.vue'
import * as browserApi from '../api/endpoints/browser'
import * as formApi from '../api/endpoints/form'
import * as flowApi from '../api/endpoints/flow'
import * as deleteApi from '../api/endpoints/delete'
import { ApiError } from '../api/errors'
import { saveDraft, loadDraft, resetMemoryDraftsForTests } from '../lib/drafts'
import { useUiStore } from '../stores/ui'
import type { BrowserMeta } from '../api/schemas/browser'
import type { FormMeta } from '../api/schemas/form'

const browserMeta: BrowserMeta = {
  hdrId: 128,
  caption: 'Sales Order',
  schemaVersion: 'v1',
  rowKey: 'doc_id',
  dateColumn: 'doc_date',
  detailHdrId: 129,
  canAdd: true,
  canRemove: true,
  columns: [
    { name: 'doc_no', caption: 'SO No', type: 'text', hidden: false },
    { name: 'doc_date', caption: 'Date', type: 'date', hidden: false },
  ],
  filters: [],
  layout: { title: 'doc_no', date: 'doc_date', badge: [], metrics: [], details: [] },
}

const formMeta: FormMeta = {
  hdrId: 129,
  caption: 'Sales Order',
  schemaVersion: 'v1',
  idField: 'doc_id',
  titleFields: ['doc_no'],
  canSave: true,
  tabs: [
    {
      name: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', type: 'integer', hidden: true, isId: true },
        { name: 'doc_no', caption: 'No', widget: 'text', type: 'text', readonly: true, update: false },
      ],
    },
  ],
  grids: {},
}

describe('Phase 2: Browser and Form Delete', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    resetMemoryDraftsForTests()
  })

  it('BrowserView deletes row after confirmation, clears draft, and disables delete for rows in flow', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue(browserMeta)
    vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [
        { doc_id: 225, doc_no: 'SO-225', doc_date: '2026-03-29', docflow_seq: 0 },
        { doc_id: 226, doc_no: 'SO-226', doc_date: '2026-03-30', docflow_seq: 1 },
      ],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })
    const delSpy = vi.spyOn(deleteApi, 'deleteBrowserRow').mockResolvedValue({
      rowId: '225',
      recordId: '225',
      detailHdrId: 129,
      deleted: true,
    })

    await saveDraft({
      userId: 'anon',
      hdrId: 129,
      recordId: 225,
      schemaVersion: 'v1',
      header: { doc_no: 'draft' },
      grids: {},
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/b/:hdrId', component: BrowserView }],
    })
    await router.push('/b/128')
    await router.isReady()

    const wrapper = mount(BrowserView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
      attachTo: document.body,
    })
    await flushPromises()
    await nextTick()

    const card225 = wrapper.find('article[data-row-key="225"]')
    const card226 = wrapper.find('article[data-row-key="226"]')

    // Row 226 has docflow_seq=1 -> delete disabled
    const delBtn226 = card226.find('button[aria-label="Delete record"]')
    expect(delBtn226.attributes('disabled')).toBeDefined()

    // Row 225 -> click Delete -> confirm modal
    const delBtn225 = card225.find('button[aria-label="Delete record"]')
    expect(delBtn225.attributes('disabled')).toBeUndefined()
    await delBtn225.trigger('click')
    await nextTick()

    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const confirmBtn = Array.from(dialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    )
    expect(confirmBtn).toBeDefined()
    confirmBtn!.click()
    await flushPromises()

    expect(delSpy).toHaveBeenCalledWith(128, 225)
    expect(await loadDraft('anon', 129, 225)).toBeNull()
    wrapper.unmount()
  })

  it('BrowserView hides delete buttons when canRemove is false', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue({ ...browserMeta, canRemove: false })
    vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [{ doc_id: 225, doc_no: 'SO-225', doc_date: '2026-03-29', docflow_seq: 0 }],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/b/:hdrId', component: BrowserView }],
    })
    await router.push('/b/128')
    await router.isReady()

    const wrapper = mount(BrowserView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()
    expect(wrapper.find('button[aria-label="Delete record"]').exists()).toBe(false)
  })

  it('FormView deletes existing record, clears draft, navigates back to browser, and handles 403 writes_disabled', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(formMeta)
    vi.spyOn(formApi, 'getFormRecord').mockResolvedValue({
      header: { doc_id: 225, doc_no: 'SO-225', docflow_seq: 0 },
      grids: {},
      schemaVersion: 'v1',
    })
    vi.spyOn(flowApi, 'getRecordFlow').mockRejectedValue(
      new ApiError(404, 'flow_not_supported', 'No flow')
    )
    const delSpy = vi
      .spyOn(deleteApi, 'deleteFormRecord')
      .mockRejectedValueOnce(new ApiError(403, 'writes_disabled', 'Disabled'))
      .mockResolvedValueOnce({ recordId: '225', deleted: true })

    await saveDraft({
      userId: 'anon',
      hdrId: 129,
      recordId: 225,
      schemaVersion: 'v1',
      header: { doc_no: 'draft' },
      grids: {},
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/b/:hdrId', component: { template: '<div>Browser</div>' } },
        { path: '/f/:hdrId/:recordId', component: FormView },
      ],
    })
    await router.push('/f/129/225?fromBrowser=128&canRemove=1')
    await router.isReady()

    const wrapper = mount(FormView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
      attachTo: document.body,
    })
    await flushPromises()
    await nextTick()

    // First attempt -> 403 writes_disabled toast
    await wrapper.find('button[aria-label="Delete record"]').trigger('click')
    await flushPromises()
    await nextTick()
    let dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    let confirmBtn = Array.from(dialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    )
    expect(confirmBtn).toBeDefined()
    confirmBtn!.click()
    await flushPromises()
    const uiStore = useUiStore(pinia)
    expect(uiStore.toasts?.some((t) => t.message.includes('turned off'))).toBe(true)

    // Second attempt -> succeeds, clears draft, navigates back to /b/128
    await wrapper.find('button[aria-label="Delete record"]').trigger('click')
    await flushPromises()
    await nextTick()
    dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    confirmBtn = Array.from(dialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    )
    expect(confirmBtn).toBeDefined()
    confirmBtn!.click()
    await flushPromises()

    expect(delSpy).toHaveBeenCalledWith(129, 225)
    expect(await loadDraft('anon', 129, 225)).toBeNull()
    expect(router.currentRoute.value.path).toBe('/b/128')
    wrapper.unmount()
  })
})
