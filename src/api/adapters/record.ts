import type { FormRecord } from '../schemas/form'
import type { AdaptedGridMeta } from './form'

export interface AdaptedGridState {
  rows: Array<Record<string, unknown>>
  deleted: number[]
}

export interface AdaptedRecord {
  header: Record<string, unknown>
  grids: Record<string, AdaptedGridState>
  schemaVersion: string
}

function makeClientRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `new_${crypto.randomUUID()}`
  }
  return `new_${Math.random().toString(36).slice(2, 11)}`
}

export function adaptRecord(
  record: FormRecord,
  gridsMeta?: Record<string, Pick<AdaptedGridMeta, 'rowKey'>>
): AdaptedRecord {
  const grids: Record<string, AdaptedGridState> = {}

  for (const [gridHdrId, gridData] of Object.entries(record.grids ?? {})) {
    const rowKey = gridsMeta?.[gridHdrId]?.rowKey
    const rows = (gridData.rows ?? []).map((row) => {
      const keyVal = rowKey ? row[rowKey] : undefined
      const cid =
        keyVal !== undefined && keyVal !== null && keyVal !== ''
          ? String(keyVal)
          : makeClientRowId()
      return {
        ...row,
        __cid: cid,
      }
    })
    grids[gridHdrId] = {
      rows,
      deleted: [...(gridData.deleted ?? [])],
    }
  }

  // Ensure every grid declared in metadata exists in state
  if (gridsMeta) {
    for (const gridHdrId of Object.keys(gridsMeta)) {
      if (!grids[gridHdrId]) {
        grids[gridHdrId] = { rows: [], deleted: [] }
      }
    }
  }

  return {
    header: { ...record.header },
    grids,
    schemaVersion: record.schemaVersion,
  }
}
