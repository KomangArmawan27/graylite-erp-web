import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { ShoppingCart, Calculator, CalendarDays, Folder, FileText } from '@lucide/vue'
import {
  fromTree,
  fromFlat,
  filterSidebarTree,
  findBestSearchMatch,
} from '../features/menu/adapters'
import { getIconForKey } from '../features/menu/icons'
import { useSidebarMenu, resetMenuFallback } from '../features/menu/useMenu'
import Sidebar from '../components/sidebar/Sidebar.vue'
import menuTreeFixture from '../mocks/fixtures/menu_tree_sample.json'
import { MenuTreeResponseSchema } from '../api/schemas/menuTree'
import * as menuTreeApi from '../api/endpoints/menuTree'
import * as menuApi from '../api/endpoints/menu'
import { ApiError } from '../api/errors'

describe('Menu icon mapping', () => {
  it('matches by prefix ignoring trailing digits and rejects paths', () => {
    expect(getIconForKey('sales5', 'folder')).toBe(ShoppingCart)
    expect(getIconForKey('accounting5', 'folder')).toBe(Calculator)
    expect(getIconForKey('schedule32', 'folder')).toBe(CalendarDays)
    expect(getIconForKey('unknown_xyz', 'folder')).toBe(Folder)
    expect(getIconForKey('unknown_xyz', 'screen')).toBe(FileText)
    expect(getIconForKey('/icons/sales.png', 'folder')).toBe(Folder)
    expect(getIconForKey(null, 'screen')).toBe(FileText)
  })
})

describe('fromTree adapter', () => {
  it('hides unsupported screens and prunes edge separators by default', () => {
    const parsed = MenuTreeResponseSchema.parse(menuTreeFixture)
    const nodes = fromTree(parsed, false)

    expect(nodes).toHaveLength(2)
    expect(nodes[0]?.label).toBe('Sales')
    // Separator before unsupported items is pruned because nothing follows it
    expect(nodes[0]?.children).toHaveLength(1)
    expect(nodes[0]?.children[0]?.label).toBe('Transactions')
    const ordersFolder = nodes[0]?.children[0]?.children[0]
    expect(ordersFolder?.label).toBe('Orders')
    const soScreen = ordersFolder?.children[0]
    expect(soScreen?.to).toBe('/b/128')
    expect(soScreen?.disabled).toBe(false)
    expect(soScreen?.subtitle).toBe('Sales Orders Management')
  })

  it('shows disabled screens with reasons when showUnsupported is true', () => {
    const parsed = MenuTreeResponseSchema.parse(menuTreeFixture)
    const nodes = fromTree(parsed, true)

    const salesChildren = nodes[0]?.children ?? []
    expect(salesChildren.map((c) => c.kind)).toEqual(['folder', 'separator', 'screen', 'screen'])
    expect(salesChildren[2]?.disabled).toBe(true)
    expect(salesChildren[2]?.disabledReason).toBe('Not available in the web app yet')
    expect(salesChildren[2]?.to).toBeNull()
    expect(salesChildren[3]?.disabled).toBe(true)
    expect(salesChildren[3]?.disabledReason).toBe('This screen is not configured')
  })

  it('prunes folders left empty after hiding unsupported screens and consecutive separators', () => {
    const tree = MenuTreeResponseSchema.parse({
      source: 'test',
      count: 4,
      items: [
        { id: 1, type: 'separator', caption: '' },
        {
          id: 2,
          type: 'folder',
          caption: 'Only Unsupported',
          children: [
            { id: 3, type: 'screen', caption: 'Report', supported: false, reason: 'unsupported_type' },
          ],
        },
        {
          id: 4,
          type: 'folder',
          caption: 'Valid',
          children: [
            { id: 5, type: 'separator', caption: '' },
            { id: 6, type: 'screen', caption: 'A', hdrId: 1, screenType: 'browser', supported: true },
            { id: 7, type: 'separator', caption: '' },
            { id: 8, type: 'separator', caption: '' },
            { id: 9, type: 'screen', caption: 'B', hdrId: 2, screenType: 'browser', supported: true },
            { id: 10, type: 'separator', caption: '' },
          ],
        },
        { id: 11, type: 'separator', caption: '' },
      ],
    })

    const nodes = fromTree(tree, false)
    expect(nodes).toHaveLength(1)
    expect(nodes[0]?.label).toBe('Valid')
    expect(nodes[0]?.children.map((c) => c.kind)).toEqual(['screen', 'separator', 'screen'])
  })

  it('enforces depth limit of 6', () => {
    // Build nested folders 8 levels deep
    let inner: Record<string, unknown> = {
      id: 100,
      type: 'screen',
      caption: 'Too Deep',
      hdrId: 100,
      screenType: 'browser',
      supported: true,
    }
    for (let d = 7; d >= 1; d--) {
      inner = { id: d, type: 'folder', caption: `L${d}`, children: [inner] }
    }
    const parsed = MenuTreeResponseSchema.parse({ source: 'test', count: 8, items: [inner] })
    // Screen at depth 7 is dropped, so empty folders are pruned away
    expect(fromTree(parsed, false)).toHaveLength(0)
  })
})

describe('fromFlat adapter', () => {
  it('groups by module and group (nulls first) and subtitles repeated captions', () => {
    const nodes = fromFlat({
      count: 3,
      items: [
        { hdrId: 1, code: 'Browser.Sales.Order', caption: 'Sales Order', type: 'browser', module: 'Sales', group: null, detailHdrId: 2 },
        { hdrId: 3, code: 'Browser.Sales.RetailSO', caption: 'Sales Order', type: 'browser', module: 'Sales', group: 'Retail', detailHdrId: 4 },
        { hdrId: 5, code: 'Browser.Purchase.PO', caption: 'Purchase Order', type: 'browser', module: 'Purchasing', group: null, detailHdrId: 6 },
      ],
    })

    expect(nodes.map((n) => n.label)).toEqual(['Sales', 'Purchasing'])
    expect(nodes[0]?.children[0]?.kind).toBe('screen')
    expect(nodes[0]?.children[0]?.to).toBe('/b/1')
    expect(nodes[0]?.children[1]?.kind).toBe('folder')
    expect(nodes[0]?.children[1]?.label).toBe('Retail')
    expect(nodes[0]?.children[1]?.children[0]?.subtitle).toBe('Retail')
  })
})

describe('Sidebar search and shortcut matching', () => {
  it('filters tree keeping ancestors and prioritizes exact shortcut match', () => {
    const parsed = MenuTreeResponseSchema.parse(menuTreeFixture)
    const nodes = fromTree(parsed, false)

    const filtered = filterSidebarTree(nodes, 'SO')
    expect(filtered).toHaveLength(1)
    expect(filtered[0]?.label).toBe('Sales')

    const best = findBestSearchMatch(filtered, 'so')
    expect(best?.hdrId).toBe(128)
    expect(best?.shortcut).toBe('SO')
  })
})

describe('useSidebarMenu source selection & fallback', () => {
  beforeEach(() => {
    resetMenuFallback()
    vi.restoreAllMocks()
  })

  function mountUseMenu(useTree: boolean) {
    const pinia = createPinia()
    setActivePinia(pinia)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    let result: ReturnType<typeof useSidebarMenu> | undefined

    const Harness = defineComponent({
      setup() {
        result = useSidebarMenu(false, { useTree })
        return () => h('div', result?.data.value.length)
      },
    })

    mount(Harness, { global: { plugins: [pinia, [VueQueryPlugin, { queryClient }]] } })
    return { getResult: () => result! }
  }

  it('uses flat menu directly when useTree is false', async () => {
    const flatSpy = vi.spyOn(menuApi, 'getMenu').mockResolvedValue({
      count: 1,
      items: [{ hdrId: 128, code: 'SO', caption: 'Sales Order', type: 'browser', module: 'Sales', group: null, detailHdrId: 129 }],
    })
    const treeSpy = vi.spyOn(menuTreeApi, 'getMenuTree')

    const { getResult } = mountUseMenu(false)
    await flushPromises()

    expect(flatSpy).toHaveBeenCalledTimes(1)
    expect(treeSpy).not.toHaveBeenCalled()
    expect(getResult().source.value).toBe('flat')
    expect(getResult().data.value[0]?.label).toBe('Sales')
  })

  it('falls back to flat menu when /v1/menu/tree returns 404', async () => {
    vi.spyOn(menuTreeApi, 'getMenuTree').mockRejectedValue(new ApiError(404, 'not_found', 'Not found'))
    const flatSpy = vi.spyOn(menuApi, 'getMenu').mockResolvedValue({
      count: 1,
      items: [{ hdrId: 128, code: 'SO', caption: 'Sales Order', type: 'browser', module: 'Sales', group: null, detailHdrId: 129 }],
    })

    const { getResult } = mountUseMenu(true)
    await flushPromises()

    expect(flatSpy).toHaveBeenCalledTimes(1)
    expect(getResult().source.value).toBe('flat')
    expect(getResult().data.value).toHaveLength(1)
  })
})

describe('Sidebar component', () => {
  beforeEach(() => {
    resetMenuFallback()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('renders tree, toggles folders, records recents on screen click, and supports collapsed rail', async () => {
    vi.spyOn(menuTreeApi, 'getMenuTree').mockResolvedValue(MenuTreeResponseSchema.parse(menuTreeFixture))

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/b/:hdrId', component: { template: '<div />' } },
      ],
    })
    await router.push('/')
    await router.isReady()

    const wrapper = mount(Sidebar, {
      props: { isCollapsed: false },
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })

    await flushPromises()
    await nextTick()

    // Top-level folders rendered
    const treeItems = wrapper.findAll('[role="treeitem"]')
    expect(treeItems.length).toBeGreaterThanOrEqual(2)

    // Click Purchasing folder to expand and click Purchase Order screen
    const purchasing = treeItems.find((el) => el.text().includes('Purchasing'))
    expect(purchasing).toBeDefined()
    await purchasing!.trigger('click')
    await nextTick()

    const poItem = wrapper.findAll('[role="treeitem"]').find((el) => el.text().includes('Purchase Order'))
    expect(poItem).toBeDefined()
    await poItem!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/b/135')
    const savedRecents = JSON.parse(localStorage.getItem('sidebar.recents.anon') ?? '[]')
    expect(savedRecents).toEqual([{ hdrId: 135, label: 'Purchase Order' }])

    // Recent dropdown starts collapsed by default, opens on click, and auto-collapses after selecting a recent item
    const recentToggle = wrapper.findAll('button').find((b) => b.text().trim() === 'Recent')
    expect(recentToggle).toBeDefined()
    expect(recentToggle!.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('a[href="/b/135"]').exists()).toBe(false)

    await recentToggle!.trigger('click')
    await nextTick()
    expect(recentToggle!.attributes('aria-expanded')).toBe('true')
    const recentLink = wrapper.find('a[href="/b/135"]')
    expect(recentLink.exists()).toBe(true)

    await recentLink.trigger('click')
    await flushPromises()
    await nextTick()
    expect(recentToggle!.attributes('aria-expanded')).toBe('false')

    // Collapsed rail mode emits expand-sidebar when clicking a folder icon
    await wrapper.setProps({ isCollapsed: true })
    await nextTick()
    const railButtons = wrapper.findAll('button[aria-label="Sales"]')
    expect(railButtons).toHaveLength(1)
    await railButtons[0]!.trigger('click')
    expect(wrapper.emitted('expand-sidebar')).toBeTruthy()
  })
})
