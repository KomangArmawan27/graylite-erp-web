import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import FlowBanner from '../features/flow/FlowBanner.vue'
import * as flowApi from '../api/endpoints/flow'

function mountFlow(props: InstanceType<typeof FlowBanner>['$props']) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return mount(FlowBanner, {
    props,
    global: {
      plugins: [createPinia(), [VueQueryPlugin, { queryClient }]],
    },
  })
}

describe('FlowBanner component', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing and makes no API call when feature flag is off', async () => {
    const spy = vi.spyOn(flowApi, 'getRecordFlow')
    const wrapper = mountFlow({ hdrId: 129, recordId: 225, enabled: false })
    await flushPromises()

    expect(spy).not.toHaveBeenCalled()
    expect(wrapper.text().trim()).toBe('')
  })

  it('renders current state badge, emits editability lock, and hides transitions when transitionsKnown is false', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockResolvedValue({
      doctypeId: 32,
      docId: 225,
      current: {
        seq: 1,
        label: 'Documented',
        color: 'blue',
        canEdit: false,
        stateAllowsEdit: true,
      },
      states: [
        { seq: 0, label: 'New Entry', color: 'red', idx: 0 },
        { seq: 1, label: 'Documented', color: 'blue', idx: 1 },
        { seq: 2, label: 'Approved', color: 'green', idx: 2 },
      ],
      transitionsKnown: false,
      transitions: [{ to: 2, label: 'Approve' }],
      history: [
        { flowId: 1, from: 0, to: 1, at: '2026-11-05T16:24:34', user: 'Aline', ok: true, message: null, docNo: 'SO-1' },
      ],
    })

    const wrapper = mountFlow({ hdrId: 129, recordId: 225, enabled: true })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('Documented')
    expect(wrapper.text()).toContain('History (1)')
    // transitionsKnown is false -> must NOT show Approve button
    expect(wrapper.text()).not.toContain('Approve')

    const emitted = wrapper.emitted('editability-change')
    expect(emitted).toBeTruthy()
    expect(emitted?.[0]?.[0]).toEqual({
      canEdit: false,
      lockMessage: 'This document is locked by the current rules.',
    })
  })

  it('shows transition buttons when transitionsKnown is true and transitions are present', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockResolvedValue({
      doctypeId: 32,
      docId: 225,
      current: { seq: 0, label: 'New Entry', color: 'red', canEdit: true, stateAllowsEdit: true },
      states: [{ seq: 1, label: 'Documented', color: 'blue', idx: 1 }],
      transitionsKnown: true,
      transitions: [{ to: 1, label: 'Submit' }],
      history: [],
    })

    const wrapper = mountFlow({ hdrId: 129, recordId: 225, enabled: true })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('New Entry')
    expect(wrapper.text()).toContain('Submit')
  })
})
