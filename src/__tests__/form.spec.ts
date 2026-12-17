import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { adaptFormMeta } from '../api/adapters/form'
import {
  recomputeFormValues,
  applyPickToTarget,
  parseValidationErrors,
} from '../features/form/useFormState'
import GridEditor from '../features/grid/GridEditor.vue'
import FormView from '../features/form/FormView.vue'
import * as formApi from '../api/endpoints/form'
import * as flowApi from '../api/endpoints/flow'
import * as optionsApi from '../api/endpoints/options'
import SelectField from '../components/fields/SelectField.vue'
import { ApiError } from '../api/errors'
import type { FormMeta } from '../api/schemas/form'

const formMetaFixture: FormMeta = {
  hdrId: 129,
  caption: 'Sales Order',
  schemaVersion: '7f02a18c',
  idField: 'doc_id',
  titleFields: ['doc_no'],
  canSave: true,
  tabs: [
    {
      caption: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', widget: 'integer', type: 'integer', readonly: true, hidden: true, isId: true },
        { name: 'doc_date', caption: 'Date', widget: 'date', type: 'date', update: true },
        { name: 'doc_no', caption: 'Number', widget: 'text', type: 'text', readonly: true, update: false },
        { name: 'cust_id', caption: 'Customer ID', widget: 'integer', type: 'integer', hidden: true, update: true },
        { name: 'cust_no', caption: 'Customer', widget: 'picker', type: 'text', pickerHdrId: 803, update: false },
        { name: 'doc_total', caption: 'Grand Total', widget: 'formula', type: 'money', readonly: true, update: true, scale: 2, expression: 'docTotal' },
        { name: 'doc_disc', caption: 'Discount', widget: 'formula', type: 'money', readonly: true, update: false, scale: 2, expression: 'MULTIDISC(docTotal, "10")' },
        { name: '', caption: '', widget: 'label', type: 'text', hidden: '', text: '<b>Date rule</b><script>window.__xss=1</script>' },
        { name: 'grid_132', caption: 'Items', widget: 'grid', type: 'grid', gridHdrId: 132 },
      ],
    },
  ],
  variables: [
    { name: 'docTotal', kind: 'aggregate', gridHdrId: 132, aggregate: 'sum', column: 'trans_total' },
  ],
  grids: {
    '132': {
      hdrId: 132,
      caption: 'Order Lines',
      rowKey: 'trans_id',
      parentField: 'doc_id',
      rowNumberField: 'trans_seq',
      canAddRemove: true,
      saveWithForm: true,
      columns: [
        { name: 'trans_id', caption: 'ID', type: 'integer', hidden: true },
        { name: 'item_id', caption: 'Item ID', type: 'integer', hidden: true, update: true },
        { name: 'item_no', caption: 'Item Code', widget: 'picker', type: 'text', pickerHdrId: 804, update: false },
        { name: 'item_desc', caption: 'Description', widget: 'text', type: 'text', readonly: true, update: false },
        { name: 'trans_qty', caption: 'Qty', widget: 'number', type: 'number', update: true, scale: 2 },
        { name: 'trans_price', caption: 'Price', widget: 'number', type: 'money', update: true, scale: 2 },
        { name: 'trans_total', caption: 'Total', widget: 'formula', type: 'money', readonly: true, update: true, scale: 2, expression: 'trans_qty * trans_price' },
      ],
      variables: [
        { name: 'gridSum', kind: 'aggregate', aggregate: 'sum', column: 'trans_total' },
      ],
    },
  },
}

describe('recomputeFormValues (Decimal)', () => {
  it('computes grid formulas, aggregates, and form formulas with Decimal precision and preserves unsupported formulas', () => {
    const adapted = adaptFormMeta(formMetaFixture)
    const header: Record<string, unknown> = {
      doc_total: '0.00',
      doc_disc: '99.50', // server-provided value for unsupported MULTIDISC
    }
    const grids = {
      '132': {
        rows: [
          { __cid: 'r1', trans_qty: '0.1', trans_price: '1.00', trans_total: '0' },
          { __cid: 'r2', trans_qty: '0.2', trans_price: '1.00', trans_total: '0' },
        ],
        deleted: [],
      },
    }

    const res = recomputeFormValues(adapted, header, grids)
    expect(grids['132'].rows[0]?.trans_total).toBe('0.10')
    expect(grids['132'].rows[1]?.trans_total).toBe('0.20')
    expect(header.doc_total).toBe('0.30')
    // Unsupported MULTIDISC preserves server value instead of wiping it
    expect(header.doc_disc).toBe('99.50')
    expect(res.unsupportedFields.has('header.doc_disc')).toBe(true)
  })
})

describe('applyPickToTarget', () => {
  it('copies matching columns case-insensitively and ignores unknown columns', () => {
    const { updated, copiedKeys } = applyPickToTarget(
      { cust_id: null, cust_no: '', cust_desc: '' },
      { CUST_ID: 7, cust_no: 'C-007', cust_desc: 'Bond Co', extra_col: 'ignored' },
      ['cust_id', 'cust_no', 'cust_desc']
    )
    expect(updated).toEqual({ cust_id: 7, cust_no: 'C-007', cust_desc: 'Bond Co' })
    expect(copiedKeys).toEqual(['cust_id', 'cust_no', 'cust_desc'])
  })
})

describe('parseValidationErrors', () => {
  it('maps header paths, grid row paths, and unmapped errors', () => {
    const parsed = parseValidationErrors([
      { path: 'header.doc_date', field: 'doc_date', code: 'required', problem: 'Date is required' },
      { path: 'grids.132.rows[2].trans_qty', field: 'trans_qty', code: 'type_mismatch', problem: 'must be > 0' },
      { code: 'rule', problem: 'Document balance mismatch' },
    ])

    expect(parsed.fieldErrors['header.doc_date']).toBe('Date is required')
    expect(parsed.fieldErrors['grids.132.rows[2].trans_qty']).toBe('must be > 0')
    expect(parsed.firstGridError).toEqual({ gridHdrId: '132', rowIndex: 2, colName: 'trans_qty' })
    expect(parsed.unmapped).toEqual(['Document balance mismatch'])
  })
})

describe('GridEditor metadata rendering', () => {
  it('renders arbitrary grid columns without hardcoded trans_qty/trans_total names', () => {
    const customMeta = adaptFormMeta({
      ...formMetaFixture,
      grids: {
        '500': {
          hdrId: 500,
          caption: 'Custom Cargo Lines',
          rowKey: 'cargo_id',
          canAddRemove: true,
          saveWithForm: true,
          columns: [
            { name: 'cargo_id', caption: 'ID', type: 'integer', hidden: true },
            { name: 'sku_code', caption: 'SKU', type: 'text', hidden: false },
            { name: 'sku_name', caption: 'Name', type: 'text', hidden: false },
            { name: 'weight_kg', caption: 'Weight', type: 'number', hidden: false, scale: 2 },
            { name: 'subtotal_amt', caption: 'Subtotal', type: 'money', hidden: false, scale: 2 },
          ],
          variables: [{ name: 'sumAmt', kind: 'aggregate', aggregate: 'sum', column: 'subtotal_amt' }],
        },
      },
    }).grids['500']!

    const wrapper = mount(GridEditor, {
      props: {
        gridMeta: customMeta,
        rows: [
          { __cid: '1', cargo_id: 1, sku_code: 'SKU-99', sku_name: 'Steel Beam', weight_kg: '12.50', subtotal_amt: '4500.00' },
        ],
      },
      global: {
        plugins: [createPinia(), [VueQueryPlugin, { queryClient: new QueryClient() }]],
      },
    })

    const text = wrapper.text()
    expect(text).toContain('SKU-99')
    expect(text).toContain('Steel Beam')
    expect(text).toContain('12.50')
    expect(text).toContain('4,500.00')
    expect(text).toContain('Est.')
  })
})

describe('FormView', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sanitizes label HTML, saves new record, replaces local state from server response, and updates route', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(formMetaFixture)
    vi.spyOn(flowApi, 'getRecordFlow').mockRejectedValue(
      new ApiError(404, 'flow_not_supported', 'No flow')
    )
    vi.spyOn(formApi, 'getNewFormRecord').mockResolvedValue({
      header: { doc_date: '2026-11-04', doc_no: '', cust_id: 1, cust_no: 'CUST-001', doc_total: '0.00', doc_disc: '0.00' },
      grids: { '132': { rows: [] } },
      schemaVersion: '7f02a18c',
    })
    const createSpy = vi.spyOn(formApi, 'createFormRecord').mockResolvedValue({
      header: { doc_id: 777, doc_date: '2026-11-04', doc_no: 'SO-SERVER-777', cust_id: 1, cust_no: 'CUST-001', doc_total: '12345.00', doc_disc: '0.00', docflow_seq: 0 },
      grids: { '132': { rows: [] } },
      schemaVersion: '7f02a18c',
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/f/:hdrId/new', component: FormView },
        { path: '/f/:hdrId/:recordId', component: FormView },
      ],
    })
    await router.push('/f/129/new')
    await router.isReady()

    const wrapper = mount(FormView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()
    await nextTick()

    // Sanitized label present, script stripped
    expect(wrapper.html()).toContain('<b>Date rule</b>')
    expect(wrapper.html()).not.toContain('<script')

    // Click Save
    const saveBtn = wrapper.findAll('button').find((b) => b.text().includes('Save'))
    expect(saveBtn).toBeDefined()
    await saveBtn!.trigger('click')
    await flushPromises()
    await nextTick()

    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/f/129/777')
    // Server is source of truth: title & total updated from server response
    expect(wrapper.text()).toContain('SO-SERVER-777')
    const totalInput = wrapper.find('#field-doc_total').element as HTMLInputElement
    expect(totalInput.value).toBe('12,345.00')
  })

  it('displays field validation errors on 422 validation_failed', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(formMetaFixture)
    vi.spyOn(formApi, 'getNewFormRecord').mockResolvedValue({
      header: { doc_date: '', cust_id: 1, cust_no: 'CUST-001', doc_total: '0.00' },
      grids: { '132': { rows: [] } },
      schemaVersion: '7f02a18c',
    })
    vi.spyOn(formApi, 'createFormRecord').mockRejectedValue(
      new ApiError(422, 'validation_failed', 'Invalid payload', 'req-422', [
        { path: 'header.doc_date', field: 'doc_date', code: 'required', problem: 'Date is required' },
      ])
    )

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/f/:hdrId/new', component: FormView }],
    })
    await router.push('/f/129/new')
    await router.isReady()

    const wrapper = mount(FormView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()

    const saveBtn = wrapper.findAll('button').find((b) => b.text().includes('Save'))
    await saveBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Date is required')
  })

  it('mounts FlowBanner and renders Posting button on an existing record route (/f/129/226)', async () => {
    vi.spyOn(formApi, 'getFormMeta').mockResolvedValue(formMetaFixture)
    vi.spyOn(formApi, 'getFormRecord').mockResolvedValue({
      header: {
        doc_id: 226,
        doc_date: '2026-03-29',
        doc_no: '',
        docflow_seq: 0,
        cust_id: 1,
        cust_no: 'CUST-001',
        doc_total: '787850.00',
      },
      grids: { '132': { rows: [] } },
      schemaVersion: '7f02a18c',
    })
    const flowSpy = vi.spyOn(flowApi, 'getRecordFlow').mockResolvedValue({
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
        { seq: 0, label: 'New Entry', color: 'red', idx: 3 },
        { seq: 10, label: 'Posted', color: null, idx: 9 },
      ],
      transitionsKnown: true,
      transitions: [{ to: 10, label: 'Posting', color: null, confirm: null, locksDocument: true }],
      history: [],
    })

    const pinia = createPinia()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/f/:hdrId/:recordId', component: FormView }],
    })
    await router.push('/f/129/226')
    await router.isReady()

    const wrapper = mount(FormView, {
      global: { plugins: [pinia, router, [VueQueryPlugin, { queryClient }]] },
    })
    await flushPromises()
    await nextTick()
    await flushPromises()

    expect(flowSpy).toHaveBeenCalledWith(129, 226)
    expect(wrapper.text()).toContain('New Entry')
    expect(wrapper.text()).toContain('Posting')
  })
})

describe('SelectField (combobox options)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('loads options from API and emits selected value', async () => {
    vi.spyOn(optionsApi, 'getFieldOptions').mockResolvedValue([
      { value: 'CASH', label: 'Cash' },
      { value: 'NET30', label: 'Net 30 Days' },
    ])

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = mount(SelectField, {
      props: {
        id: 'field-term',
        hdrId: 129,
        fieldName: 'pay_term',
        modelValue: '',
      },
      global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    })

    await flushPromises()
    await nextTick()

    const select = wrapper.find('select')
    expect(select.text()).toContain('Net 30 Days')
    await select.setValue('NET30')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['NET30'])
  })
})
