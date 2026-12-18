import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import BrowserView from '../features/browser/BrowserView.vue'
import * as browserApi from '../api/endpoints/browser'
import type { BrowserMeta } from '../api/schemas/browser'

const baseMeta: BrowserMeta = {
  hdrId: 128,
  caption: 'Sales Order',
  schemaVersion: 'v1',
  rowKey: 'doc_id',
  dateColumn: 'doc_date',
  detailHdrId: 129,
  canAdd: true,
  canRemove: true,
  columns: [
    { name: 'doc_date', caption: 'SO Date', type: 'date', hidden: false, scale: 0, width: 100 },
    { name: 'doc_no', caption: 'SO Number', type: 'text', hidden: false, scale: 0, width: 120 },
    { name: 'cust_desc', caption: 'Customer', type: 'text', hidden: false, scale: 0, width: 180 },
    { name: 'doc_total', caption: 'Total', type: 'money', hidden: false, scale: 2, width: 120 },
    { name: 'flow_state', caption: 'State', type: 'text', hidden: false, scale: 0, width: 100 },
    { name: 'doc_extern', caption: 'External Ref', type: 'text', hidden: false, scale: 0, width: 100 },
  ],
  filters: [
    { name: 'ADate', label: 'Date From', type: 'date', default: '2026-01-01', required: true, hidden: false },
    { name: 'BDate', label: 'Date To', type: 'date', default: '2026-12-31', required: true, hidden: false },
  ],
  layout: {
    title: 'doc_no',
    date: 'doc_date',
    subtitle: 'cust_desc',
    badge: ['flow_state'],
    metrics: ['doc_total'],
    details: ['doc_extern'],
  },
}

async function mountBrowser(hdrId: number) {
  const pinia = createPinia()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/b/:hdrId', component: BrowserView },
      { path: '/f/:hdrId/new', component: { template: '<div>New</div>' } },
      { path: '/f/:hdrId/:recordId', component: { template: '<div>Record</div>' } },
    ],
  })
  await router.push(`/b/${hdrId}`)
  await router.isReady()

  const wrapper = mount(BrowserView, {
    global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
  })
  return { wrapper, router }
}

describe('BrowserView', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('renders card slots, empty-title fallback, HTML flow badge, formatted money, and collapsible details', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue(baseMeta)
    vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [
        {
          doc_id: 225,
          doc_no: '',
          doc_date: '2026-03-29',
          cust_desc: 'Acme Corp',
          doc_total: '840000.0000',
          flow_state: "<div style='color:red'>New Entry</div>",
          doc_extern: 'PO-ACME-99',
        },
      ],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })

    const { wrapper, router } = await mountBrowser(128)
    await flushPromises()
    await nextTick()

    const card = wrapper.find('article[data-row-key="225"]')
    expect(wrapper.find('table').exists()).toBe(true)

    const cardText = card.text()
    expect(cardText).toContain('New entry #225')
    expect(cardText).toContain('29-03-2026')
    expect(cardText).toContain('Acme Corp')
    expect(cardText).toContain('New Entry')
    expect(cardText).toContain('840,000.00')
    expect(wrapper.html()).not.toContain("<div style='color:red'>")
    // Card details collapsed by default
    expect(cardText).not.toContain('PO-ACME-99')

    // Expand card details without navigating
    const showMoreBtn = card.findAll('button').find((b) => b.text().includes('Show more'))
    expect(showMoreBtn).toBeDefined()
    await showMoreBtn!.trigger('click')
    await nextTick()
    expect(card.text()).toContain('PO-ACME-99')
    expect(router.currentRoute.value.path).toBe('/b/128')

    // Clicking the card navigates to the detail form
    await card.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/f/129/225')
  })

  it('blocks rows request when a required filter has no value until filled and applied', async () => {
    const metaWithoutDefault: BrowserMeta = {
      ...baseMeta,
      filters: [
        { name: 'ADate', label: 'Date From', type: 'date', default: null, required: true, hidden: false },
      ],
    }
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue(metaWithoutDefault)
    const rowsSpy = vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })

    const { wrapper } = await mountBrowser(128)
    await flushPromises()

    expect(rowsSpy).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Filters required')

    const input = wrapper.find('#filter-ADate')
    await input.setValue('2026-01-01')
    const applyBtn = wrapper.findAll('button').find((b) => b.text().includes('Apply Filters'))
    await applyBtn!.trigger('click')
    await flushPromises()

    expect(rowsSpy).toHaveBeenCalledTimes(1)
  })

  it('hides Add button and disables row click when detailHdrId is null', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue({
      ...baseMeta,
      hdrId: 900,
      detailHdrId: null,
      canAdd: true,
    })
    vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [
        {
          doc_id: 10,
          doc_no: 'RO-001',
          doc_date: '2026-03-29',
          cust_desc: 'ReadOnly Co',
          doc_total: '100.00',
          flow_state: 'Closed',
          doc_extern: '',
        },
      ],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })

    const { wrapper, router } = await mountBrowser(900)
    await flushPromises()

    expect(wrapper.find('button[aria-label="Add New"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Add New')

    await wrapper.find('article[data-row-key="10"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/b/900')
  })

  it('loads additional pages via Load more button', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue(baseMeta)
    const rowsSpy = vi
      .spyOn(browserApi, 'getBrowserRows')
      .mockResolvedValueOnce({
        items: [
          {
            doc_id: 1,
            doc_no: 'SO-001',
            doc_date: '2026-03-01',
            cust_desc: 'Page 1 Co',
            doc_total: '100.00',
            flow_state: 'New',
            doc_extern: '',
          },
        ],
        pageSize: 1,
        hasMore: true,
        nextCursor: '1',
      })
      .mockResolvedValueOnce({
        items: [
          {
            doc_id: 2,
            doc_no: 'SO-002',
            doc_date: '2026-03-02',
            cust_desc: 'Page 2 Co',
            doc_total: '200.00',
            flow_state: 'Approved',
            doc_extern: '',
          },
        ],
        pageSize: 1,
        hasMore: false,
        nextCursor: null,
      })

    const { wrapper } = await mountBrowser(128)
    await flushPromises()
    expect(wrapper.text()).toContain('SO-001')

    const loadMoreBtn = wrapper.findAll('button').find((b) => b.text().includes('Load more'))
    expect(loadMoreBtn).toBeDefined()
    await loadMoreBtn!.trigger('click')
    await flushPromises()

    expect(rowsSpy).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('SO-001')
    expect(wrapper.text()).toContain('SO-002')
    expect(wrapper.text()).toContain('End of list')
  })

  it('defaults to table view and persists explicit cards/table view preference', async () => {
    vi.spyOn(browserApi, 'getBrowserMeta').mockResolvedValue(baseMeta)
    vi.spyOn(browserApi, 'getBrowserRows').mockResolvedValue({
      items: [
        {
          doc_id: 1,
          doc_no: 'SO-001',
          doc_date: '2026-03-01',
          cust_desc: 'Acme Corp',
          doc_total: '100.00',
          flow_state: 'New',
          doc_extern: 'REF-1',
        },
      ],
      pageSize: 50,
      hasMore: false,
      nextCursor: null,
    })

    const { wrapper } = await mountBrowser(128)
    await flushPromises()
    await nextTick()

    const tableBtn = wrapper.find('button[aria-label="Table view"]')
    const cardsBtn = wrapper.find('button[aria-label="Cards view"]')

    expect(wrapper.find('table').exists()).toBe(true)
    expect(tableBtn.attributes('aria-pressed')).toBe('true')
    expect(cardsBtn.attributes('aria-pressed')).toBe('false')

    // Switch to Cards view
    await cardsBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('table').exists()).toBe(false)
    expect(localStorage.getItem('browser.anon.128.viewMode')).toBe('cards')

    // Switch back to Table view
    await tableBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('table').exists()).toBe(true)
    expect(localStorage.getItem('browser.anon.128.viewMode')).toBe('table')
  })
})
