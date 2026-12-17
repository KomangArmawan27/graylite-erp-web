import { http, HttpResponse } from 'msw'
import menuTreeFixture from './fixtures/menu_tree_sample.json'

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
    { name: 'doc_date', caption: 'SO Date', widget: 'text', type: 'date', hidden: false, scale: 0, width: 100 },
    { name: 'doc_no', caption: 'SO Number', widget: 'text', type: 'text', hidden: false, scale: 0, width: 120 },
    { name: 'cust_desc', caption: 'Customer', widget: 'text', type: 'text', hidden: false, scale: 0, width: 180 },
    { name: 'doc_total', caption: 'Total', widget: 'number', type: 'money', hidden: false, scale: 2, width: 120 },
    { name: 'flow_state', caption: 'State', widget: 'text', type: 'text', hidden: false, scale: 0, width: 110 },
    { name: 'doc_extern', caption: 'External Ref', widget: 'text', type: 'text', hidden: false, scale: 0, width: 120 },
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
    details: ['doc_extern'],
  },
  commands: [],
}

const mockReadOnlyBrowserMeta = {
  ...mockBrowserMeta,
  hdrId: 900,
  caption: 'Sales Summary (Read Only)',
  detailHdrId: null,
  canAdd: false,
  canRemove: false,
}

const mockBrowserRowsList: Array<Record<string, unknown>> = [
  {
    doc_id: 225,
    doc_no: '',
    doc_date: '2026-03-29',
    doc_total: '840000.0000',
    cust_desc: 'Acme Corp',
    flow_state: "<div style='color:red'>New Entry</div>",
    doc_extern: 'PO-ACME-99',
  },
  {
    doc_id: 226,
    doc_no: 'SO-2026-002',
    doc_date: '2026-03-30',
    doc_total: '1250000.0000',
    cust_desc: 'Globex Inc',
    flow_state: "<div style='color:green'>Approved</div>",
    doc_extern: 'PO-GLX-102',
  },
  {
    doc_id: 227,
    doc_no: 'SO-2026-003',
    doc_date: '2026-04-02',
    doc_total: '420500.5000',
    cust_desc: 'Initech LLC',
    flow_state: "<div style='color:blue'>In Progress</div>",
    doc_extern: 'PO-INI-44',
  },
]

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
      name: 'General',
      fields: [
        { name: 'doc_id', caption: 'ID', widget: 'integer', type: 'integer', readonly: true, hidden: true, isId: true },
        { name: 'doc_date', caption: 'Date', widget: 'date', type: 'date', readonly: false, update: true },
        { name: 'doc_no', caption: 'Number', widget: 'text', type: 'text', readonly: true, update: false },
        { name: 'cust_id', caption: 'Customer ID', widget: 'integer', type: 'integer', hidden: true, update: true },
        { name: 'cust_no', caption: 'Customer', widget: 'picker', type: 'text', pickerHdrId: 803, update: false },
        { name: 'cust_desc', caption: 'Customer Name', widget: 'text', type: 'text', readonly: true, update: false, inlineWithPrevious: true },
        { name: 'doc_total', caption: 'Grand Total', widget: 'formula', type: 'money', readonly: true, update: true, scale: 2, expression: 'docTotal' },
        { name: '', caption: '', widget: 'label', type: 'text', hidden: '', text: '<b>Format date:</b> dd-mm-yyyy' },
        { name: 'grid_132', caption: 'Items', widget: 'grid', type: 'grid', gridHdrId: 132 },
      ],
    },
  ],
  variables: [
    { name: 'DocID', kind: 'field', from: 'doc_id' },
    { name: 'docTotal', kind: 'aggregate', gridHdrId: 132, aggregate: 'sum', column: 'trans_total' },
  ],
  commands: [
    { id: 10, name: 'Print SO', confirm: null, order: 1 },
    { id: 11, name: 'Create PL', confirm: 'Create a Picking List for this Sales Order?', order: 2 },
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
        { name: 'trans_total', caption: 'Total', widget: 'formula', type: 'money', readonly: true, update: true, scale: 2, expression: 'trans_qty * trans_price' },
      ],
      variables: [
        { name: 'docTotal', kind: 'aggregate', aggregate: 'sum', column: 'trans_total' },
      ],
    },
  },
}

const mockFormNew = {
  header: {
    doc_date: '2026-11-04',
    doc_no: '',
    cust_id: 1,
    cust_no: 'CUST-001',
    cust_desc: 'Acme Corp',
    doc_total: '0.00',
    docflow_seq: 0,
  },
  grids: {
    '132': {
      rows: [],
    },
  },
  schemaVersion: '7f02a18c',
}

const mockCustomerPickerMeta = {
  hdrId: 803,
  caption: 'Customers',
  rowKey: 'cust_id',
  columns: [
    { name: 'cust_id', caption: 'ID', type: 'integer', hidden: true },
    { name: 'cust_no', caption: 'Code', type: 'text', hidden: false },
    { name: 'cust_desc', caption: 'Name', type: 'text', hidden: false },
  ],
}

const mockCustomerPickerRows = [
  { cust_id: 1, cust_no: 'CUST-001', cust_desc: 'Acme Corp' },
  { cust_id: 2, cust_no: 'CUST-002', cust_desc: 'Globex Inc' },
  { cust_id: 3, cust_no: 'CUST-003', cust_desc: 'Initech LLC' },
]

const mockItemPickerMeta = {
  hdrId: 804,
  caption: 'Items',
  rowKey: 'item_id',
  columns: [
    { name: 'item_id', caption: 'ID', type: 'integer', hidden: true },
    { name: 'item_no', caption: 'Item Code', type: 'text', hidden: false },
    { name: 'item_desc', caption: 'Description', type: 'text', hidden: false },
    { name: 'trans_price', caption: 'Unit Price', type: 'money', hidden: false, scale: 2 },
  ],
}

const mockItemPickerRows = [
  { item_id: 10, item_no: 'ITEM-01', item_desc: 'Standard Widget', trans_price: '55000.00' },
  { item_id: 11, item_no: 'ITEM-02', item_desc: 'Premium Gadget', trans_price: '120000.00' },
]

let lastIdempotencyKey: string | null = null
let lastCreatedRecord: { header: Record<string, unknown>; grids: Record<string, unknown>; schemaVersion?: string } | null = null

export const handlers = [
  http.post('/v1/auth/login', async () => {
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

  http.get('/v1/auth/me', async () => {
    return HttpResponse.json({
      id: 1,
      login: 'admin',
      roles: ['Admin'],
      ccId: 1,
      divId: null,
      wareId: 1,
      sid: 'mock-sid-1',
    })
  }),

  http.get('/v1/menu', async () => {
    return HttpResponse.json(mockMenu)
  }),

  http.get('/v1/meta/browser/:hdrId', async ({ params }) => {
    const id = Number(params.hdrId)
    if (id === 900) {
      return HttpResponse.json(mockReadOnlyBrowserMeta)
    }
    return HttpResponse.json({ ...mockBrowserMeta, hdrId: id })
  }),

  http.get('/v1/browsers/:hdrId/rows', async ({ request }) => {
    const url = new URL(request.url)
    const aDate = url.searchParams.get('ADate')
    const bDate = url.searchParams.get('BDate')
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const sort = url.searchParams.get('sort')
    const cursor = url.searchParams.get('cursor')
    const pageSize = Math.max(1, Number(url.searchParams.get('pageSize') ?? '50'))

    if (!aDate || !bDate) {
      return HttpResponse.json(
        {
          error: {
            code: 'invalid_filter',
            message: 'Required date filters are missing',
            requestId: 'mock-req-filter',
          },
        },
        { status: 422 }
      )
    }

    if (cursor === 'bad_cursor') {
      return HttpResponse.json(
        { error: { code: 'invalid_cursor', message: 'Invalid cursor', requestId: 'mock-req-cursor' } },
        { status: 422 }
      )
    }

    let items = mockBrowserRowsList.filter((row) => {
      const d = String(row.doc_date ?? '')
      if (d && (d < aDate || d > bDate)) return false
      if (!q) return true
      return (
        String(row.doc_no ?? '').toLowerCase().includes(q) ||
        String(row.cust_desc ?? '').toLowerCase().includes(q) ||
        String(row.doc_extern ?? '').toLowerCase().includes(q)
      )
    })

    if (sort) {
      const [col, dir] = sort.split(':')
      if (col) {
        items = [...items].sort((a, b) => {
          const av = String(a[col] ?? '')
          const bv = String(b[col] ?? '')
          return dir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv)
        })
      }
    }

    const offset = cursor ? Number(cursor) : 0
    const slice = items.slice(offset, offset + pageSize)
    const nextOffset = offset + pageSize
    const hasMore = nextOffset < items.length

    return HttpResponse.json({
      items: slice,
      pageSize,
      hasMore,
      nextCursor: hasMore ? String(nextOffset) : null,
    })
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

    const body = (await request.json()) as {
      header: Record<string, unknown>
      grids: Record<string, { rows: Array<Record<string, unknown>>; deleted?: number[] }>
      schemaVersion?: string
    }
    if (body.schemaVersion === 'stale') {
      return HttpResponse.json(
        { error: { code: 'schema_stale', message: 'Form configuration changed', requestId: 'mock-stale' } },
        { status: 409 }
      )
    }

    const newId = Math.floor(Math.random() * 1000) + 300
    const savedGrids: Record<string, { rows: Array<Record<string, unknown>> }> = {}
    for (const [gid, g] of Object.entries(body.grids ?? {})) {
      savedGrids[gid] = {
        rows: (g.rows ?? []).map((r, idx) => ({
          ...r,
          trans_id: r.trans_id ?? idx + 1,
        })),
      }
    }
    const savedRecord = {
      schemaVersion: mockFormMeta.schemaVersion,
      header: {
        ...body.header,
        doc_id: newId,
        doc_no: `SO-2026-${newId}`,
        docflow_seq: 0,
      },
      grids: savedGrids,
    }
    lastCreatedRecord = savedRecord
    return HttpResponse.json(savedRecord)
  }),

  http.put('/v1/forms/:hdrId/records/:recordId', async ({ params, request }) => {
    const body = (await request.json()) as {
      header: Record<string, unknown>
      grids: Record<string, { rows: Array<Record<string, unknown>>; deleted?: number[] }>
      schemaVersion?: string
    }
    if (body.schemaVersion === 'stale') {
      return HttpResponse.json(
        { error: { code: 'schema_stale', message: 'Form configuration changed', requestId: 'mock-stale' } },
        { status: 409 }
      )
    }

    const recId = Number(params.recordId)
    const savedGrids: Record<string, { rows: Array<Record<string, unknown>> }> = {}
    for (const [gid, g] of Object.entries(body.grids ?? {})) {
      savedGrids[gid] = {
        rows: (g.rows ?? []).map((r, idx) => ({
          ...r,
          trans_id: r.trans_id ?? 100 + idx,
        })),
      }
    }
    const savedRecord = {
      schemaVersion: mockFormMeta.schemaVersion,
      header: {
        ...body.header,
        doc_id: recId,
        doc_no: String(body.header.doc_no || `SO-2026-${recId}`),
        docflow_seq: 0,
      },
      grids: savedGrids,
    }
    lastCreatedRecord = savedRecord
    return HttpResponse.json(savedRecord)
  }),

  http.get('/v1/meta/picker/:hdrId', async ({ params }) => {
    const id = Number(params.hdrId)
    if (id === 804) {
      return HttpResponse.json(mockItemPickerMeta)
    }
    return HttpResponse.json(mockCustomerPickerMeta)
  }),

  http.get('/v1/pickers/:hdrId/rows', async ({ params, request }) => {
    const id = Number(params.hdrId)
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const page = Math.max(1, Number(url.searchParams.get('page') ?? '1'))
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? '30')))

    const sourceRows: Array<Record<string, unknown>> =
      id === 804 ? mockItemPickerRows : mockCustomerPickerRows

    const filtered = !q
      ? sourceRows
      : sourceRows.filter((r) =>
          Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
        )

    const offset = (page - 1) * pageSize
    const items = filtered.slice(offset, offset + pageSize)

    return HttpResponse.json({ items })
  }),

  http.post('/v1/screens/:hdrId/commands/:cmdId/run', async ({ params }) => {
    const cmdId = Number(params.cmdId)
    if (cmdId === 10) {
      return HttpResponse.json({
        ok: true,
        message: null,
        actions: [{ type: 'openReport' }],
        dropped: 0,
      })
    }
    return HttpResponse.json({
      ok: true,
      message: 'Command completed successfully.',
      actions: [{ type: 'refresh' }],
      dropped: 0,
    })
  }),

  http.get('/v1/forms/:hdrId/records/:recordId/flow', async ({ params }) => {
    const docId = Number(params.recordId)
    return HttpResponse.json({
      doctypeId: 32,
      docId,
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
        { seq: 3, label: 'Canceled', color: null, idx: 4 },
        { seq: 4, label: 'Delivered', color: null, idx: 5 },
        { seq: 5, label: 'Cancel Remaining', color: null, idx: 6 },
        { seq: 6, label: 'Closed', color: null, idx: 7 },
        { seq: 255, label: 'Void', color: null, idx: 8 },
        { seq: 10, label: 'Posted', color: null, idx: 9 },
      ],
      transitionsKnown: true,
      transitions: [
        { to: 10, label: 'Posting', color: null, confirm: null, locksDocument: true },
      ],
      history: [],
    })
  }),

  http.post('/v1/forms/:hdrId/records/:recordId/flow/transitions', async ({ params, request }) => {
    const docId = Number(params.recordId)
    const body = (await request.json()) as { from: number; to: number }
    const isPosted = body.to === 10
    const isVoid = body.to === 255
    const states = [
      { seq: 1, label: 'Documented', color: 'red', idx: 1 },
      { seq: 2, label: 'Approved', color: 'blue', idx: 2 },
      { seq: 0, label: 'New Entry', color: 'red', idx: 3 },
      { seq: 3, label: 'Canceled', color: null, idx: 4 },
      { seq: 4, label: 'Delivered', color: null, idx: 5 },
      { seq: 5, label: 'Cancel Remaining', color: null, idx: 6 },
      { seq: 6, label: 'Closed', color: null, idx: 7 },
      { seq: 255, label: 'Void', color: null, idx: 8 },
      { seq: 10, label: 'Posted', color: null, idx: 9 },
    ]
    const current = isPosted
      ? { seq: 10, label: 'Posted', color: null, canEdit: false, stateAllowsEdit: false }
      : isVoid
        ? { seq: 255, label: 'Void', color: null, canEdit: false, stateAllowsEdit: false }
        : { seq: 0, label: 'New Entry', color: 'red', canEdit: true, stateAllowsEdit: true }
    const transitions = isPosted
      ? [
          { to: 255, label: 'batal', color: 'green', confirm: null, locksDocument: true },
          { to: 0, label: 'Revise', color: null, confirm: null, locksDocument: false },
        ]
      : isVoid
        ? []
        : [{ to: 10, label: 'Posting', color: null, confirm: null, locksDocument: true }]

    return HttpResponse.json({
      flowId: 4921165,
      from: body.from,
      to: body.to,
      docNo: '',
      flow: {
        doctypeId: 32,
        docId,
        current,
        states,
        transitionsKnown: true,
        transitions,
        history: [
          {
            flowId: 4921165,
            from: body.from,
            to: body.to,
            at: '2026-12-17 12:16:33.207000',
            user: 'Administrator',
            ok: true,
            message: null,
            docNo: '',
          },
        ],
      },
      record: {
        schemaVersion: mockFormMeta.schemaVersion,
        header: {
          doc_id: docId,
          doc_no: `SO2603${String(docId).padStart(4, '0')}`,
          doc_date: '2026-03-29',
          cust_id: 1,
          cust_no: 'CUST-001',
          cust_desc: 'Acme Corp',
          doc_total: '787850.0000',
          docflow_seq: body.to,
        },
        grids: {
          '132': {
            rows: [
              { trans_id: 1, item_id: 10, item_no: 'ITEM-01', item_desc: 'Widget', trans_qty: '10', trans_price: '78785.00', trans_total: '787850.00' },
            ],
          },
        },
      },
    })
  }),

  http.get('/v1/forms/:hdrId/fields/:name/options', async () => {
    return HttpResponse.json({
      options: [
        { id: 'CASH', name: 'Cash' },
        { id: 'NET30', name: 'Net 30 Days' },
        { id: 'NET60', name: 'Net 60 Days' },
      ],
    })
  }),

  http.delete('/v1/browsers/:hdrId/rows/:rowId', async ({ params }) => {
    const rowId = Number(params.rowId)
    const idx = mockBrowserRowsList.findIndex((r) => Number(r.doc_id) === rowId)
    if (idx === -1) {
      return HttpResponse.json(
        { error: { code: 'not_found', message: 'Record not found', requestId: 'mock-del-404' } },
        { status: 404 }
      )
    }
    mockBrowserRowsList.splice(idx, 1)
    return HttpResponse.json({
      rowId: String(rowId),
      recordId: String(rowId),
      detailHdrId: 129,
      deleted: true,
    })
  }),

  http.delete('/v1/forms/:hdrId/records/:recordId', async ({ params }) => {
    const recordId = Number(params.recordId)
    const idx = mockBrowserRowsList.findIndex((r) => Number(r.doc_id) === recordId)
    if (idx !== -1) {
      mockBrowserRowsList.splice(idx, 1)
    }
    return HttpResponse.json({
      recordId: String(recordId),
      deleted: true,
    })
  }),

  http.get('/v1/meta/grid/:hdrId', async ({ params }) => {
    return HttpResponse.json({
      ...mockFormMeta.grids['132'],
      hdrId: Number(params.hdrId),
    })
  }),

  http.get('/v1/grids/:hdrId/rows', async ({ request }) => {
    const url = new URL(request.url)
    const parentId = url.searchParams.get('parentId')
    const allRows = [
      { trans_id: 1, doc_id: 225, item_id: 10, item_no: 'ITEM-01', item_desc: 'Standard Widget', trans_qty: '2.00', trans_price: '55000.00', trans_total: '110000.00' },
      { trans_id: 2, doc_id: 226, item_id: 11, item_no: 'ITEM-02', item_desc: 'Premium Gadget', trans_qty: '1.00', trans_price: '120000.00', trans_total: '120000.00' },
    ]
    const items = parentId ? allRows.filter((r) => String(r.doc_id) === parentId) : allRows
    return HttpResponse.json({ items })
  }),

  http.get('/v1/admin/lint', async () => {
    return HttpResponse.json({
      reports: [
        { level: 'warning', message: 'Multi-statement TVF [Sales].[Order.Browser] (type=TF) referenced by browser(s): Browser.Sales.Order(128)' },
        { level: 'info', message: 'All Control.Objects trees passed cycle check.' },
      ],
    })
  }),

  http.get('/v1/admin/metrics', async () => {
    return HttpResponse.json({
      windowSize: 240,
      slowQueries: 1,
      statusCounts: { '200': 210, '304': 25, '404': 5 },
      cache: {
        'meta.browser_columns': { hits: 84, misses: 3 },
        'meta.screen_single': { hits: 150, misses: 5 },
      },
      routes: {
        'GET /v1/browsers/{hdrId}/rows': { count: 42, p50Ms: 145.2, p95Ms: 410.8, dbP95Ms: 398.1 },
        'GET /v1/menu/tree': { count: 18, p50Ms: 12.4, p95Ms: 35.1, dbP95Ms: 28.0 },
      },
      pools: {
        read: 'Pool size: 5 Connections in pool: 2 Current Overflow: -3 Current Checked out connections: 0',
        write: 'Pool size: 5 Connections in pool: 1 Current Overflow: -4 Current Checked out connections: 0',
      },
    })
  }),

  http.post('/v1/admin/cache/refresh', async () => {
    return HttpResponse.json({
      ok: true,
      message: 'Cache cleared',
      cachesCleared: 11,
    })
  }),

  http.get('/health', async () => {
    return HttpResponse.json({ status: 'ok' })
  }),

  http.get('/health/db', async () => {
    return HttpResponse.json({ status: 'ok', database: 'connected' })
  }),

  http.get('/v1/menu/tree', async () => {
    return HttpResponse.json(menuTreeFixture)
  }),
]
