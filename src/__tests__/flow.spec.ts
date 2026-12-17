import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import FlowBanner from '../features/flow/FlowBanner.vue'
import * as flowApi from '../api/endpoints/flow'
import { FlowResponseSchema, FlowTransitionResponseSchema } from '../api/schemas/flow'
import { ApiError } from '../api/errors'

const liveInitialFlow = {
  doctypeId: 32,
  docId: 226,
  current: {
    seq: 0,
    label: 'New Entry',
    color: 'red',
    canEdit: true,
    stateAllowsEdit: true,
  },
  states: [
    { seq: 1, label: 'Documented', color: 'red', idx: 1 },
    { seq: 2, label: 'Approved', color: 'blue', idx: 2 },
    { seq: 0, label: 'New Entry', color: 'red', idx: 3 },
    { seq: 255, label: 'Void', color: null, idx: 8 },
    { seq: 10, label: 'Posted', color: null, idx: 9 },
  ],
  transitionsKnown: true,
  transitions: [{ to: 10, label: 'Posting', color: null, confirm: null, locksDocument: true }],
  history: [],
}

const liveTransitionResponse = {
  flowId: 4921165,
  from: 0,
  to: 10,
  docNo: '',
  flow: {
    ...liveInitialFlow,
    current: {
      seq: 10,
      label: 'Posted',
      color: null,
      canEdit: false,
      stateAllowsEdit: false,
    },
    transitions: [
      { to: 255, label: 'batal', color: 'green', confirm: null, locksDocument: true },
      { to: 0, label: 'Revise', color: null, confirm: null, locksDocument: false },
    ],
    history: [
      {
        flowId: 4921165,
        from: 0,
        to: 10,
        at: '2026-12-17 12:16:33.207000',
        user: 'komang',
        ok: true,
        message: null,
        docNo: '',
      },
    ],
  },
  record: {
    header: {
      doc_id: 226,
      doc_no: 'SO26030001',
      docflow_seq: 10,
      doc_total: '787850.0000',
    },
    grids: { '132': { rows: [] } },
    schemaVersion: '26966969',
  },
}

function mountFlow(
  props: InstanceType<typeof FlowBanner>['$props'],
  attach = false
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = mount(FlowBanner, {
    props,
    attachTo: attach ? document.body : undefined,
    global: {
      plugins: [createPinia(), [VueQueryPlugin, { queryClient }]],
    },
  })
  return { wrapper, queryClient }
}

describe('FlowBanner component', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('validates real graylite-be GET /flow and POST /flow/transitions payloads', () => {
    const parsedFlow = FlowResponseSchema.parse(liveInitialFlow)
    expect(parsedFlow.transitions[0]?.label).toBe('Posting')
    expect(parsedFlow.transitions[0]?.locksDocument).toBe(true)

    const parsedTx = FlowTransitionResponseSchema.parse(liveTransitionResponse)
    expect(parsedTx.flow?.current.label).toBe('Posted')
    expect(parsedTx.record?.header.doc_no).toBe('SO26030001')
  })

  it('renders nothing and makes no API call when feature flag is off', async () => {
    const spy = vi.spyOn(flowApi, 'getRecordFlow')
    const { wrapper } = mountFlow({ hdrId: 129, recordId: 225, enabled: false })
    await flushPromises()

    expect(spy).not.toHaveBeenCalled()
    expect(wrapper.text().trim()).toBe('')
  })

  it('renders current state badge, emits editability lock, and hides transitions when transitionsKnown is false', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockResolvedValue(
      FlowResponseSchema.parse({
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
    )

    const { wrapper } = mountFlow({ hdrId: 129, recordId: 225, enabled: true })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('Documented')
    expect(wrapper.text()).toContain('History (1)')
    expect(wrapper.text()).not.toContain('Approve')

    const emitted = wrapper.emitted('editability-change')
    expect(emitted).toBeTruthy()
    expect(emitted?.[0]?.[0]).toEqual({
      canEdit: false,
      lockMessage: 'This document is locked by the current rules.',
    })
  })

  it('applies a live Posting transition, replaces record, updates to Posted with batal/Revise, and invalidates browser rows', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockResolvedValue(FlowResponseSchema.parse(liveInitialFlow))
    const txSpy = vi.spyOn(flowApi, 'runFlowTransition').mockResolvedValue({
      status: 200,
      data: FlowTransitionResponseSchema.parse(liveTransitionResponse),
    })

    const { wrapper, queryClient } = mountFlow({ hdrId: 129, recordId: 226, enabled: true }, true)
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('New Entry')
    const postingBtn = wrapper.findAll('button').find((b) => b.text().includes('Posting'))
    expect(postingBtn).toBeDefined()
    await postingBtn!.trigger('click')
    await flushPromises()
    await nextTick()

    // Confirmation dialog shows target state name and lock warning
    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain('New Entry → Posted')
    expect(dialog!.textContent).toContain('lock the document')

    const confirmBtn = Array.from(dialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm'
    )
    expect(confirmBtn).toBeDefined()
    confirmBtn!.click()
    await flushPromises()
    await nextTick()

    expect(txSpy).toHaveBeenCalledWith(129, 226, { from: 0, to: 10 }, expect.any(String))
    expect(wrapper.emitted('record-replaced')?.[0]?.[0]).toMatchObject({
      header: { doc_no: 'SO26030001', docflow_seq: 10 },
    })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['rows'] })

    // Updated UI reflects Posted state with batal and Revise transitions
    expect(wrapper.text()).toContain('Posted')
    expect(wrapper.text()).toContain('batal')
    expect(wrapper.text()).toContain('Revise')
    expect(wrapper.text()).toContain('History (1)')
    wrapper.unmount()
  })

  it('hides cleanly without error when GET .../flow returns 404 flow_not_supported (master data)', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockRejectedValue(
      new ApiError(404, 'flow_not_supported', 'Not a workflow table')
    )

    const { wrapper } = mountFlow({ hdrId: 129, recordId: 225, enabled: true })
    await flushPromises()
    await nextTick()

    expect(wrapper.text().trim()).toBe('')
    expect(wrapper.emitted('editability-change')).toBeUndefined()
  })

  it('shows inline error with Retry on non-404 flow load failure', async () => {
    vi.spyOn(flowApi, 'getRecordFlow').mockRejectedValue(
      new ApiError(500, 'internal_error', 'Database hiccup', 'req-500')
    )

    const { wrapper } = mountFlow({ hdrId: 129, recordId: 225, enabled: true })
    await flushPromises()
    await nextTick()

    expect(wrapper.text()).toContain('Database hiccup')
    expect(wrapper.text()).toContain('req-500')
    expect(wrapper.text()).toContain('Retry')
  })

  it('loads flow and renders Posting button by default when enabled prop is omitted', async () => {
    const getSpy = vi
      .spyOn(flowApi, 'getRecordFlow')
      .mockResolvedValue(FlowResponseSchema.parse(liveInitialFlow))

    const { wrapper } = mountFlow({ hdrId: 129, recordId: 226 })
    await flushPromises()
    await nextTick()

    expect(getSpy).toHaveBeenCalledWith(129, 226)
    expect(wrapper.text()).toContain('New Entry')
    expect(wrapper.text()).toContain('Posting')
  })
})
