import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import {
  buildCommandValues,
  executeCommandActions,
  screenHasDocIdVariable,
} from '../features/commands/useCommands'
import CommandBar from '../features/commands/CommandBar.vue'
import * as commandsApi from '../api/endpoints/commands'
import { ApiError } from '../api/errors'

describe('Commands helpers', () => {
  it('builds values strictly from kind=field variables and skips _-prefixed names', () => {
    const values = buildCommandValues(
      [
        { name: 'DocID', kind: 'field', from: 'doc_id' },
        { name: 'CustID', kind: 'field', from: 'cust_id' },
        { name: '_internal', kind: 'field', from: 'doc_id' },
        { name: 'docTotal', kind: 'aggregate', gridHdrId: 132, column: 'trans_total' },
      ],
      { doc_id: 225, cust_id: 7, doc_no: 'SO-001' }
    )

    expect(values).toEqual({ DocID: 225, CustID: 7 })
    expect(screenHasDocIdVariable([{ name: 'DocID', kind: 'field', from: 'doc_id' }])).toBe(true)
  })

  it('executes allowed actions in order and ignores unknown actions', async () => {
    const order: string[] = []
    await executeCommandActions(
      [
        { type: 'save' },
        { type: 'refresh' },
        { type: 'alert', message: 'Done!' },
        { type: 'openReport' },
        { type: 'openLink' },
        { type: 'unknown_future_action' },
      ],
      {
        onSave: () => {
          order.push('save')
        },
        onRefresh: () => {
          order.push('refresh')
        },
        onAlert: (m) => {
          order.push(`alert:${m}`)
        },
      }
    )

    expect(order).toEqual([
      'save',
      'refresh',
      'alert:Done!',
      'alert:Reports are not available yet.',
      'alert:This action is not available yet.',
    ])
  })
})

describe('CommandBar component', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing when feature flag is off', () => {
    const wrapper = mount(CommandBar, {
      props: {
        hdrId: 129,
        commands: [{ id: 10, name: 'Print SO', confirm: null, order: 1 }],
        mode: 'form',
        enabled: false,
      },
      global: { plugins: [createPinia()] },
    })

    expect(wrapper.text().trim()).toBe('')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('renders commands when enabled, disables on unsaved DocID form, and executes command with allowed values', async () => {
    const runSpy = vi.spyOn(commandsApi, 'runScreenCommand').mockResolvedValue({
      ok: true,
      message: 'Executed',
      actions: [{ type: 'refresh' }],
      dropped: 0,
    })

    // Unsaved new form -> disabled when DocID variable exists
    const unsavedWrapper = mount(CommandBar, {
      props: {
        hdrId: 129,
        commands: [{ id: 11, name: 'Create PL', confirm: null, order: 1 }],
        mode: 'form',
        variables: [{ name: 'DocID', kind: 'field', from: 'doc_id' }],
        header: {},
        recordId: null,
        enabled: true,
      },
      global: { plugins: [createPinia()] },
    })
    const disabledBtn = unsavedWrapper.findAll('button').find((b) => b.text().includes('Create PL'))
    expect(disabledBtn?.attributes('disabled')).toBeDefined()

    // Saved form -> runs command and emits refresh
    const savedWrapper = mount(CommandBar, {
      props: {
        hdrId: 129,
        commands: [{ id: 11, name: 'Create PL', confirm: null, order: 1 }],
        mode: 'form',
        variables: [{ name: 'DocID', kind: 'field', from: 'doc_id' }],
        header: { doc_id: 225, secret_col: 'nope' },
        recordId: 225,
        dirty: false,
        enabled: true,
      },
      global: { plugins: [createPinia()] },
    })

    const btn = savedWrapper.findAll('button').find((b) => b.text().includes('Create PL'))
    await btn!.trigger('click')
    await flushPromises()
    await nextTick()

    expect(runSpy).toHaveBeenCalledWith(129, 11, { DocID: 225 })
    expect(savedWrapper.emitted('refresh')).toBeTruthy()
  })

  it('shows server message in dialog on 422 rule_violation without emitting refresh', async () => {
    vi.spyOn(commandsApi, 'runScreenCommand').mockRejectedValue(
      new ApiError(422, 'rule_violation', 'Credit limit exceeded for customer')
    )

    const wrapper = mount(CommandBar, {
      props: {
        hdrId: 129,
        commands: [{ id: 11, name: 'Create PL', confirm: null, order: 1 }],
        mode: 'form',
        variables: [{ name: 'DocID', kind: 'field', from: 'doc_id' }],
        header: { doc_id: 225 },
        recordId: 225,
        dirty: false,
        enabled: true,
      },
      global: { plugins: [createPinia()] },
      attachTo: document.body,
    })

    const btn = wrapper.findAll('button').find((b) => b.text().includes('Create PL'))
    await btn!.trigger('click')
    await flushPromises()
    await nextTick()

    expect(document.body.textContent).toContain('Credit limit exceeded for customer')
    expect(wrapper.emitted('refresh')).toBeUndefined()
    wrapper.unmount()
  })

  it('renders command buttons by default when enabled prop is omitted', () => {
    const wrapper = mount(CommandBar, {
      props: {
        hdrId: 129,
        commands: [{ id: 11, name: 'Create PL', confirm: null, order: 1 }],
        mode: 'form',
        header: { doc_id: 225 },
        recordId: 225,
      },
      global: { plugins: [createPinia()] },
    })

    expect(wrapper.text()).toContain('Create PL')
  })
})
