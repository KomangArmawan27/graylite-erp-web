import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import {
  saveDraft,
  loadDraft,
  deleteDraft,
  clearUserDrafts,
  resetMemoryDraftsForTests,
} from '../lib/drafts'
import FormView from '../features/form/FormView.vue'
import * as formApi from '../api/endpoints/form'
import type { FormMeta } from '../api/schemas/form'

const minimalMeta: FormMeta = {
  hdrId: 129,
  caption: 'Sales Order',
  schemaVersion: 'v2',
  idField: 'doc_id',
  canSave: true,
  tabs: [
    {
      caption: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', type: 'integer', hidden: true, isId: true },
        { name: 'doc_remark', caption: 'Remark', widget: 'text', type: 'text', update: true },
      ],
    },
  ],
  grids: {},
}

describe('Drafts storage', () => {
  beforeEach(() => {
    resetMemoryDraftsForTests()
  })

  it('saves, loads, deletes, and clears drafts per user', async () => {
    await saveDraft({
      userId: 'u1',
      hdrId: 129,
      recordId: null,
      schemaVersion: 'v2',
      header: { doc_remark: 'Draft note' },
      grids: {},
    })
    await saveDraft({
      userId: 'u2',
      hdrId: 129,
      recordId: null,
      schemaVersion: 'v2',
      header: { doc_remark: 'Other user' },
      grids: {},
    })

    const loaded = await loadDraft('u1', 129, null)
    expect(loaded?.header.doc_remark).toBe('Draft note')

    await clearUserDrafts('u1')
    expect(await loadDraft('u1', 129, null)).toBeNull()
    expect((await loadDraft('u2', 129, null))?.header.doc_remark).toBe('Other user')

    await deleteDraft('u2', 129, null)
    expect(await loadDraft('u2', 129, null)).toBeNull()
  })
})

describe('FormView draft restore and schemaVersion guard', () => {
  beforeEach(() => {
    resetMemoryDraftsForTests()
    vi.restoreAllMocks()
  })

  async function mountForm() {
    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/f/:hdrId/new', component: FormView }],
    })
    await router.push('/f/129/new')
    await router.isReady()
    return mount(FormView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
  }

  it('offers Restore draft when schemaVersion matches and applies draft edits', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(minimalMeta)
    vi.spyOn(formApi, 'getNewFormRecord').mockResolvedValue({
      header: { doc_remark: 'Original' },
      grids: {},
      schemaVersion: 'v2',
    })

    await saveDraft({
      userId: 'anon',
      hdrId: 129,
      recordId: null,
      schemaVersion: 'v2',
      header: { doc_remark: 'Restored text' },
      grids: {},
    })

    const wrapper = await mountForm()
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('An unsaved draft was found')
    const restoreBtn = wrapper.findAll('button').find((b) => b.text().includes('Restore draft'))
    await restoreBtn!.trigger('click')
    await nextTick()

    const input = wrapper.find('#field-doc_remark').element as HTMLInputElement
    expect(input.value).toBe('Restored text')
  })

  it('auto-discards a draft whose schemaVersion does not match the loaded meta', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(minimalMeta)
    vi.spyOn(formApi, 'getNewFormRecord').mockResolvedValue({
      header: { doc_remark: 'Original' },
      grids: {},
      schemaVersion: 'v2',
    })

    await saveDraft({
      userId: 'anon',
      hdrId: 129,
      recordId: null,
      schemaVersion: 'v1_old',
      header: { doc_remark: 'Stale draft' },
      grids: {},
    })

    const wrapper = await mountForm()
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).not.toContain('An unsaved draft was found')
    expect(await loadDraft('anon', 129, null)).toBeNull()
  })
})
