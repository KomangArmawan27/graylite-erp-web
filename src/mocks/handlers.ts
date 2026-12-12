import { http, HttpResponse } from 'msw'

const mockMenu = {
  count: 2,
  items: [
    {
      hdrId: 128,
      code: 'Browser.Sales.Order',
      caption: 'Sales Order',
      type: 'browser',
      module: 'Sales',
      group: null,
      detailHdrId: 129,
    },
    {
      hdrId: 135,
      code: 'Browser.Purchase.Order',
      caption: 'Purchase Order',
      type: 'browser',
      module: 'Purchasing',
      group: null,
      detailHdrId: 136,
    },
  ],
}

const mockBrowserMeta = {
  hdrId: 128,
  caption: 'Sales Order',
  schemaVersion: '7f02a18c',
  rowKey: 'doc_id',
  dateColumn: 'doc_date',
  detailHdrId: 129,
  canAdd: true,
  canRemove: true,
  columns: [
    { name: 'doc_date', caption: 'SO Date', widget: 'text', type: 'date', hidden: false, scale: 0, width: 75 },
    { name: 'doc_no', caption: 'SO Number', widget: 'text', type: 'text', hidden: false, scale: 0, width: 100 },
    { name: 'cust_desc', caption: 'Customer', widget: 'text', type: 'text', hidden: false, scale: 0, width: 150 },
    { name: 'doc_total', caption: 'Total', widget: 'number', type: 'money', hidden: false, scale: 2, width: 100 },
    { name: 'flow_state', caption: 'State', widget: 'text', type: 'text', hidden: false, scale: 0, width: 90 },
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
    details: [],
  },
  commands: [],
}

const mockBrowserRows = {
  items: [
    {
      doc_id: 225,
      doc_no: 'SO-2026-001',
      doc_date: '2026-03-29',
      doc_total: '840000.0000',
      cust_desc: 'Acme Corp',
      flow_state: "<div style='color:red'>New Entry</div>",
    },
    {
      doc_id: 226,
      doc_no: 'SO-2026-002',
      doc_date: '2026-03-30',
      doc_total: '1250000.0000',
      cust_desc: 'Globex Inc',
      flow_state: "<div style='color:green'>Approved</div>",
    },
  ],
  pageSize: 50,
  hasMore: false,
  nextCursor: null,
}

const mockFormMeta = {
  hdrId: 129,
  caption: 'Sales Order Form',
  schemaVersion: '7f02a18c',
  idField: 'doc_id',
  titleFields: ['doc_no'],
  docHeader: true,
  canSave: true,
  journalView: false,
  tabs: [
    {
      caption: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', widget: 'integer', type: 'integer', readonly: true, hidden: true, isId: true },
        { name: 'doc_date', caption: 'Date', widget: 'date', type: 'date', readonly: false, update: true },
        { name: 'doc_no', caption: 'Number', widget: 'text', type: 'text', readonly: true, update: false },
        { name: 'cust_id', caption: 'Customer ID', widget: 'integer', type: 'integer', hidden: true, update: true },
        { name: 'cust_no', caption: 'Customer', widget: 'picker', type: 'text', pickerHdrId: 803, update: false },
        { name: 'cust_desc', caption: 'Customer Name', widget: 'text', type: 'text', readonly: true, update: false, inlineWithPrevious: true },
        { name: 'doc_total', caption: 'Grand Total', widget: 'number', type: 'money', readonly: true, update: true, expression: 'docTotal' },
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
        { name: 'item_no', caption: 'Item Code', widget: 'picker', type: 'text', pickerHdrId: 804, update: true },
        { name: 'item_desc', caption: 'Description', widget: 'text', type: 'text', readonly: true, update: false },
        { name: 'trans_qty', caption: 'Qty', widget: 'number', type: 'number', update: true, scale: 2 },
        { name: 'trans_price', caption: 'Price', widget: 'number', type: 'money', update: true, scale: 2 },
        { name: 'trans_total', caption: 'Total', widget: 'formula', type: 'money', update: true, scale: 2, expression: 'trans_qty * trans_price' },
      ],
    },
  },
}

const mockFormNew = {
  header: {
    doc_date: '2026-11-04',
    cust_id: 1,
    cust_no: 'CUST-001',
    cust_desc: 'Acme Corp',
    doc_total: '0.00',
  },
  grids: {
    '132': {
      rows: [],
    },
  },
  schemaVersion: '7f02a18c',
}

const mockPickerMeta = {
  hdrId: 803,
  caption: 'Customers',
  rowKey: 'cust_id',
  columns: [
    { name: 'cust_id', caption: 'ID', type: 'integer', hidden: true },
    { name: 'cust_no', caption: 'Code', type: 'text', hidden: false },
    { name: 'cust_desc', caption: 'Name', type: 'text', hidden: false },
  ],
}

const mockPickerRows = {
  items: [
    { cust_id: 1, cust_no: 'CUST-001', cust_desc: 'Acme Corp' },
    { cust_id: 2, cust_no: 'CUST-002', cust_desc: 'Globex Inc' },
  ],
  pageSize: 50,
  hasMore: false,
  nextCursor: null,
}

let lastIdempotencyKey: string | null = null
let lastCreatedRecord: any = null

export const handlers = [
  http.post('/v1/auth/login', async ({ request }) => {
    return HttpResponse.json({
      accessToken: 'mock_access_token_123',
      refreshToken: 'mock_refresh_token_456',
      user: { id: 1, login: 'admin', name: 'Administrator', roles: ['admin'] },
    })
  }),

  http.post('/v1/auth/refresh', async () => {
    return HttpResponse.json({
      accessToken: 'mock_access_token_new',
      refreshToken: 'mock_refresh_token_new',
    })
  }),

  http.post('/v1/auth/logout', async () => {
    return HttpResponse.json({ ok: true })
  }),

  http.get('/v1/me', async () => {
    return HttpResponse.json({ id: 1, login: 'admin', name: 'Administrator', roles: ['admin'] })
  }),

  http.get('/v1/menu', async () => {
    return HttpResponse.json(mockMenu)
  }),

  http.get('/v1/meta/browser/:hdrId', async ({ params }) => {
    return HttpResponse.json(mockBrowserMeta)
  }),

  http.get('/v1/browsers/:hdrId/rows', async () => {
    return HttpResponse.json(mockBrowserRows)
  }),

  http.get('/v1/meta/form/:hdrId', async () => {
    return HttpResponse.json(mockFormMeta)
  }),

  http.get('/v1/forms/:hdrId/new', async () => {
    return HttpResponse.json(mockFormNew)
  }),

  http.get('/v1/forms/:hdrId/records/:recordId', async ({ params }) => {
    if (lastCreatedRecord && String(params.recordId) === String(lastCreatedRecord.header.doc_id)) {
      return HttpResponse.json(lastCreatedRecord)
    }
    return HttpResponse.json({
      header: { doc_id: Number(params.recordId), doc_no: `SO-2026-${params.recordId}`, doc_date: '2026-03-29', cust_id: 1, cust_no: 'CUST-001', cust_desc: 'Acme Corp', doc_total: '840000.00' },
      grids: {
        '132': {
          rows: [
            { trans_id: 1, item_id: 10, item_no: 'ITEM-01', item_desc: 'Widget', trans_qty: '10', trans_price: '84000.00', trans_total: '840000.00' },
          ],
        },
      },
      schemaVersion: '7f02a18c',
    })
  }),

  http.post('/v1/forms/:hdrId/records', async ({ request }) => {
    const idempotencyKey = request.headers.get('Idempotency-Key')
    if (idempotencyKey && idempotencyKey === lastIdempotencyKey && lastCreatedRecord) {
      return HttpResponse.json(lastCreatedRecord, {
        headers: { 'Idempotent-Replay': 'true' },
      })
    }
    if (idempotencyKey) {
      lastIdempotencyKey = idempotencyKey
    }

    const body = (await request.json()) as any
    const newId = Math.floor(Math.random() * 1000) + 300
    const savedRecord = {
      ...body,
      header: {
        ...body.header,
        doc_id: newId,
        doc_no: `SO-2026-${newId}`,
      },
    }
    lastCreatedRecord = savedRecord
    return HttpResponse.json(savedRecord)
  }),

  http.get('/v1/meta/picker/:hdrId', async () => {
    return HttpResponse.json(mockPickerMeta)
  }),

  http.get('/v1/pickers/:hdrId/rows', async () => {
    return HttpResponse.json(mockPickerRows)
  }),

  http.get('/v1/menu/tree', async () => {
    return HttpResponse.json({
      source: 'control.objects',
      count: 3,
      items: [
        {
          id: 1,
          type: 'folder',
          caption: 'Sales',
          title: null,
          iconKey: 'sales5',
          shortcut: null,
          children: [
            {
              id: 6,
              type: 'screen',
              caption: 'Sales Order',
              title: 'Sales Orders Management',
              iconKey: 'sales',
              shortcut: 'SO',
              command: 'Browser.Sales.Order',
              hdrId: 128,
              screenType: 'browser',
              detailHdrId: 129,
              supported: true,
              reason: null,
            },
            {
              id: 7,
              type: 'separator',
              caption: '',
            },
            {
              id: 8,
              type: 'screen',
              caption: 'Unsupported Report',
              title: null,
              iconKey: 'report',
              shortcut: null,
              command: 'Report.Sales',
              hdrId: 999,
              screenType: 'report',
              detailHdrId: null,
              supported: false,
              reason: 'unsupported_type',
            },
          ],
        },
      ],
    })
  }),
]
