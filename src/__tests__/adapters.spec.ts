import { describe, it, expect } from 'vitest'
import { adaptBrowserMeta } from '../api/adapters/browser'
import { adaptFormMeta } from '../api/adapters/form'
import { adaptRecord } from '../api/adapters/record'
import { MenuTreeResponseSchema } from '../api/schemas/menuTree'
import type { BrowserMeta } from '../api/schemas/browser'
import type { FormMeta, FormRecord } from '../api/schemas/form'

describe('Browser Meta Adapter', () => {
  it('treats only true as hidden, normalizes unknown column types, evaluates filter expressions, and computes fallback layout', () => {
    const raw: BrowserMeta = {
      hdrId: 128,
      caption: 'Sales Order',
      schemaVersion: 'v1',
      rowKey: 'doc_id',
      dateColumn: 'doc_date',
      detailHdrId: 129,
      columns: [
        { name: 'doc_id', caption: 'ID', type: 'integer', hidden: true },
        { name: 'doc_no', caption: 'SO No', type: 'text', hidden: '', width: 90 },
        { name: 'doc_date', caption: 'Date', type: 'date', hidden: false, width: 80 },
        { name: 'cust_desc', caption: 'Customer', type: 'weird_custom', hidden: false, width: 200 },
        { name: 'flow_state', caption: 'State', type: 'text', hidden: false, width: 90 },
        { name: 'doc_total', caption: 'Total', type: 'money', hidden: false, scale: 2, width: 110 },
        { name: 'doc_extern', caption: 'Ref', type: 'text', hidden: false, width: 80 },
      ],
      filters: [
        { name: 'ADate', label: 'From', type: 'date', default: '2026-01-01', required: true, hidden: false },
        { name: 'BDate', label: 'To', type: 'date', default: null, defaultExpression: 'EDOM("2026-03-10")', required: true, hidden: '' },
        { name: 'HiddenF', label: 'Hidden', type: 'text', default: null, hidden: true },
      ],
      layout: null,
    }

    const adapted = adaptBrowserMeta(raw)
    expect(adapted.visibleColumns.map((c) => c.name)).toEqual([
      'doc_no',
      'doc_date',
      'cust_desc',
      'flow_state',
      'doc_total',
      'doc_extern',
    ])
    expect(adapted.columnMap.get('cust_desc')?.type).toBe('text')
    expect(adapted.visibleFilters).toHaveLength(2)
    expect(adapted.filters[1]?.default).toBe('2026-03-31')
    expect(adapted.layout).toEqual({
      title: 'doc_no',
      date: 'doc_date',
      subtitle: 'cust_desc',
      badge: ['flow_state'],
      metrics: ['doc_total'],
      details: ['doc_extern'],
    })
  })
})

describe('Form Meta & Record Adapters', () => {
  it('normalizes form booleans and assigns per-grid rowKey __cid in adaptRecord', () => {
    const rawForm: FormMeta = {
      hdrId: 129,
      caption: 'Sales Order',
      schemaVersion: 'v1',
      idField: 'doc_id',
      canSave: '',
      tabs: [
        {
          caption: 'Main',
          fields: [
            { name: 'doc_id', caption: 'ID', type: 'number', hidden: true, isId: true },
            { name: '', caption: '', widget: 'label', type: 'text', hidden: '', text: '<b>Info</b>' },
          ],
        },
      ],
      grids: {
        '132': {
          hdrId: 132,
          caption: 'Lines',
          rowKey: 'trans_id',
          canAddRemove: true,
          saveWithForm: true,
          columns: [{ name: 'trans_id', caption: 'ID', type: 'integer', hidden: true }],
        },
      },
    }

    const adaptedForm = adaptFormMeta(rawForm)
    expect(adaptedForm.canSave).toBe(true)
    expect(adaptedForm.tabs[0]?.fields[1]?.hidden).toBe(false)

    const rawRecord: FormRecord = {
      header: { doc_id: 225 },
      grids: {
        '132': {
          rows: [{ trans_id: 501, doc_id: 225 }, { doc_id: 225 }],
        },
      },
      schemaVersion: 'v1',
    }

    const adaptedRec = adaptRecord(rawRecord, adaptedForm.grids)
    expect(adaptedRec.grids['132']?.rows[0]?.__cid).toBe('501')
    expect(String(adaptedRec.grids['132']?.rows[1]?.__cid)).toMatch(/^new_/)
  })
})

describe('MenuTree Schema', () => {
  it('drops unknown node types instead of crashing', () => {
    const parsed = MenuTreeResponseSchema.parse({
      source: 'control.objects',
      count: 2,
      items: [
        {
          id: 1,
          type: 'folder',
          caption: 'Sales',
          children: [
            { id: 2, type: 'future_widget', caption: 'Ignore Me' },
            { id: 3, type: 'screen', caption: 'SO', hdrId: 128, screenType: 'browser', supported: true },
          ],
        },
        { id: 99, type: 'unknown_root', caption: 'Drop' },
      ],
    })

    expect(parsed.items).toHaveLength(1)
    const folder = parsed.items[0]
    expect(folder?.type).toBe('folder')
    const children = folder?.type === 'folder' ? folder.children : []
    expect(children).toHaveLength(1)
    expect(children[0]?.id).toBe(3)
  })
})
