import Decimal from 'decimal.js'
import type { AdaptedFormMeta } from '../../api/adapters/form'

export interface GridPayloadState {
  rows: Array<Record<string, unknown>>
  deleted?: number[]
}

export interface SavePayload {
  schemaVersion: string
  header: Record<string, unknown>
  grids: Record<string, { rows: Array<Record<string, unknown>>; deleted?: number[] }>
}

function serializeValue(val: unknown, type?: string): unknown {
  if (val instanceof Decimal) {
    return val.isNaN() || !val.isFinite() ? null : val.toString()
  }

  const normalizedType = (type ?? 'text').toLowerCase()

  if (normalizedType === 'text' || normalizedType === 'textarea') {
    if (val === null || val === undefined) return ''
    return String(val)
  }

  if (val === '' || val === null || val === undefined) {
    return null
  }

  if (normalizedType === 'boolean') {
    return Boolean(val)
  }

  if (normalizedType === 'money' || normalizedType === 'number') {
    try {
      const dec = new Decimal(String(val))
      return dec.isNaN() || !dec.isFinite() ? null : dec.toString()
    } catch {
      return String(val)
    }
  }

  if (normalizedType === 'integer') {
    if (typeof val === 'number') return Number.isFinite(val) ? Math.trunc(val) : null
    const parsed = Number(String(val).trim())
    return Number.isInteger(parsed) ? parsed : null
  }

  return val
}

function isUpdatableItem(item: {
  update?: boolean | '' | null
  readonly?: boolean | '' | null
  widget?: string
  isId?: boolean
}): boolean {
  if (item.isId === true) return false
  if (item.update !== true) return false
  if (item.readonly === true && item.widget !== 'formula') return false
  return true
}

export function buildSavePayload(
  meta: AdaptedFormMeta,
  headerValues: Record<string, unknown>,
  gridsState: Record<string, GridPayloadState>
): SavePayload {
  const header: Record<string, unknown> = {}
  const idFieldLower = meta.idField.toLowerCase()

  for (const [lowerName, field] of meta.fieldMap.entries()) {
    if (!field.name || lowerName === idFieldLower) continue
    if (!isUpdatableItem(field)) continue

    const rawVal = headerValues[field.name]
    if (rawVal !== undefined) {
      header[field.name] = serializeValue(rawVal, field.type)
    }
  }

  const grids: SavePayload['grids'] = {}

  if (meta.grids) {
    for (const [gridHdrId, gridMeta] of Object.entries(meta.grids)) {
      if (gridMeta.saveWithForm !== true) continue

      const gridState = gridsState[gridHdrId] ?? { rows: [], deleted: [] }
      const rows = gridState.rows.map((row) => {
        const cleanRow: Record<string, unknown> = {}

        // Include rowKey only for existing rows; omit for new rows
        const rowKeyVal = row[gridMeta.rowKey]
        if (rowKeyVal !== undefined && rowKeyVal !== null && rowKeyVal !== '') {
          cleanRow[gridMeta.rowKey] = rowKeyVal
        }

        // Never send parentField or rowNumberField (server assigns them)
        for (const col of gridMeta.columns) {
          if (!col.name) continue
          if (
            col.name === gridMeta.rowKey ||
            col.name === gridMeta.parentField ||
            col.name === gridMeta.rowNumberField
          ) {
            continue
          }
          if (!isUpdatableItem(col)) continue

          const rawVal = row[col.name]
          if (rawVal !== undefined) {
            cleanRow[col.name] = serializeValue(rawVal, col.type)
          }
        }

        return cleanRow
      })

      const entry: { rows: Array<Record<string, unknown>>; deleted?: number[] } = { rows }
      if (gridState.deleted && gridState.deleted.length > 0) {
        entry.deleted = [...gridState.deleted]
      }
      grids[gridHdrId] = entry
    }
  }

  return {
    schemaVersion: meta.schemaVersion,
    header,
    grids,
  }
}
