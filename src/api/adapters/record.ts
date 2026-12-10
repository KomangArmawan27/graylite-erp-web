import type { FormRecord } from '../schemas/form'

export function adaptRecord(record: FormRecord, rowKey: string = 'doc_id') {
  const grids: Record<string, { rows: Array<Record<string, any>>; deleted?: number[] }> = {}

  for (const [gridHdrId, gridData] of Object.entries(record.grids)) {
    const rows = (gridData.rows ?? []).map((row, idx) => ({
      ...row,
      __cid: row[rowKey] !== undefined && row[rowKey] !== null && row[rowKey] !== '' ? String(row[rowKey]) : `new_${Math.random().toString(36).substr(2, 9)}`,
    }))
    grids[gridHdrId] = {
      rows,
      deleted: gridData.deleted ?? [],
    }
  }

  return {
    ...record,
    grids,
  }
}
