import { describe, it, expect } from 'vitest'
import Decimal from 'decimal.js'
import { adaptFormMeta } from '../api/adapters/form'
import { buildSavePayload } from '../lib/payload'
import type { FormMeta } from '../api/schemas/form'

const sampleFormMeta: FormMeta = {
  hdrId: 129,
  caption: 'Sales Order',
  schemaVersion: '7f02a18c',
  idField: 'doc_id',
  canSave: true,
  tabs: [
    {
      caption: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', widget: 'integer', type: 'integer', readonly: true, hidden: true, update: true, isId: true },
        { name: 'doc_date', caption: 'Date', widget: 'date', type: 'date', readonly: false, update: true },
        { name: 'doc_no', caption: 'Number', widget: 'text', type: 'text', readonly: true, update: true },
        { name: 'cust_id', caption: 'Customer ID', widget: 'integer', type: 'integer', hidden: true, update: true },
        { name: 'cust_no', caption: 'Customer', widget: 'picker', type: 'text', pickerHdrId: 803, update: false },
        { name: 'doc_remark', caption: 'Remark', widget: 'text', type: 'text', readonly: false, update: true },
        { name: 'doc_total', caption: 'Total', widget: 'formula', type: 'money', readonly: true, update: true, expression: 'docTotal' },
        { name: '', caption: '', widget: 'label', type: 'text', hidden: '', text: '<b>Note</b>' },
      ],
    },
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
        { name: 'doc_id', caption: 'Parent', type: 'integer', hidden: true, update: true },
        { name: 'trans_seq', caption: 'No', type: 'integer', hidden: false, update: true },
        { name: 'item_id', caption: 'Item ID', type: 'integer', hidden: true, update: true },
        { name: 'item_no', caption: 'Item Code', widget: 'picker', type: 'text', pickerHdrId: 804, update: false },
        { name: 'trans_qty', caption: 'Qty', widget: 'number', type: 'number', update: true, scale: 2 },
        { name: 'trans_price', caption: 'Price', widget: 'number', type: 'money', update: true, scale: 2 },
        { name: 'trans_total', caption: 'Total', widget: 'formula', type: 'money', readonly: true, update: true, expression: 'trans_qty * trans_price' },
        { name: 'trans_note', caption: 'Note', widget: 'text', type: 'text', update: true },
        { name: 'computed_readonly_not_saved', caption: 'X', widget: 'formula', type: 'money', readonly: true, update: false, expression: 'trans_qty' },
      ],
    },
  },
}

describe('buildSavePayload', () => {
  it('sends only updatable fields, preserves formula exception, and omits server-controlled fields', () => {
    const adapted = adaptFormMeta(sampleFormMeta)
    const payload = buildSavePayload(
      adapted,
      {
        doc_id: 225,
        doc_date: '2026-11-04',
        doc_no: 'SO-001',
        cust_id: 1,
        cust_no: 'CUST-001',
        doc_remark: '',
        doc_total: new Decimal('550000.00'),
        docflow_seq: 0,
      },
      {
        '132': {
          rows: [
            {
              __cid: 'new_1',
              doc_id: 225,
              trans_seq: 1,
              item_id: 10,
              item_no: 'ITEM-01',
              trans_qty: '10',
              trans_price: '55000.50',
              trans_total: new Decimal('550005'),
              trans_note: '',
              computed_readonly_not_saved: '10',
            },
            {
              __cid: '88',
              trans_id: 88,
              doc_id: 225,
              trans_seq: 2,
              item_id: 11,
              item_no: 'ITEM-02',
              trans_qty: '',
              trans_price: '100',
              trans_total: '0',
              trans_note: 'ok',
            },
          ],
          deleted: [77],
        },
      }
    )

    expect(payload.schemaVersion).toBe('7f02a18c')

    // Header: doc_id, doc_no (readonly non-formula), cust_no (update:false), docflow_seq omitted
    expect(payload.header).toEqual({
      doc_date: '2026-11-04',
      cust_id: 1,
      doc_remark: '',
      doc_total: '550000',
    })

    // Grid 132: no parentField (doc_id), no rowNumberField (trans_seq), no display fields (item_no)
    expect(payload.grids['132']).toEqual({
      rows: [
        {
          item_id: 10,
          trans_qty: '10',
          trans_price: '55000.5',
          trans_total: '550005',
          trans_note: '',
        },
        {
          trans_id: 88,
          item_id: 11,
          trans_qty: null,
          trans_price: '100',
          trans_total: '0',
          trans_note: 'ok',
        },
      ],
      deleted: [77],
    })
  })

  it('omits deleted key when no rows were deleted', () => {
    const adapted = adaptFormMeta(sampleFormMeta)
    const payload = buildSavePayload(adapted, { doc_date: '2026-11-04' }, { '132': { rows: [], deleted: [] } })
    expect(payload.grids['132']).toEqual({ rows: [] })
    expect('deleted' in payload.grids['132']!).toBe(false)
  })
})
