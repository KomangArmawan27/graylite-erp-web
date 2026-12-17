import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import GridPage from '../features/grid/GridPage.vue'
import * as gridApi from '../api/endpoints/grid'
import { fromTree } from '../features/menu/adapters'
import { MenuTreeResponseSchema } from '../api/schemas/menuTree'

describe('Phase 4: Standalone Grid Viewer (/g/:hdrId)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders standalone grid meta columns and formatted rows with parentId query param', async () => {
    vi.spyOn(gridApi, 'getGridMeta').mockResolvedValue({
      hdrId: 132,
      caption: 'Sales Item',
      rowKey: 'trans_id',
      parentField: 'doc_id',
      canAddRemove: false,
      saveWithForm: false,
      columns: [
        { name: 'trans_id', caption: 'ID', type: 'integer', hidden: true, readonly: true, update: false },
        { name: 'item_no', caption: 'Item Code', type: 'text', hidden: false, readonly: true, update: false },
        { name: 'trans_total', caption: 'Total', type: 'money', scale: 2, hidden: false, readonly: true, update: false },
      ],
      visibleColumns: [
        { name: 'item_no', caption: 'Item Code', type: 'text', hidden: false, readonly: true, update: false },
        { name: 'trans_total', caption: 'Total', type: 'money', scale: 2, hidden: false, readonly: true, update: false },
      ],
    })
    const rowsSpy = vi.spyOn(gridApi, 'getGridRows').mockResolvedValue({
      items: [{ trans_id: 1, item_no: 'ITM-01', trans_total: '110000.00' }],
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/g/:hdrId', component: GridPage }],
    })
    await router.push('/g/132?parentId=225')
    await router.isReady()

    const wrapper = mount(GridPage, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()
    await nextTick()

    expect(rowsSpy).toHaveBeenCalledWith(132, '225')
    expect(wrapper.text()).toContain('Sales Item')
    expect(wrapper.text()).toContain('ITM-01')
    expect(wrapper.text()).toContain('110,000.00')
  })

  it('routes supported grid menu items to /g/:hdrId in fromTree', () => {
    const parsed = MenuTreeResponseSchema.parse({
      source: 'control.objects',
      count: 1,
      items: [
        {
          id: 1,
          type: 'folder',
          caption: 'Tools',
          children: [
            {
              id: 2,
              type: 'screen',
              caption: 'Standalone Grid',
              hdrId: 132,
              screenType: 'grid',
              supported: true,
            },
          ],
        },
      ],
    })
    const tree = fromTree(parsed, false)
    expect(tree[0]?.children[0]?.to).toBe('/g/132')
    expect(tree[0]?.children[0]?.disabled).toBe(false)
  })
})
