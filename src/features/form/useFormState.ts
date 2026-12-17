import Decimal from 'decimal.js'
import type { AdaptedFormMeta, AdaptedGridMeta } from '../../api/adapters/form'
import type { AdaptedGridState } from '../../api/adapters/record'
import type { ErrorDetail } from '../../api/schemas/errors'
import { evaluateFormula, type ExprValue } from '../../lib/expr'
import { toDecimal, type Cell } from '../../api/adapters/value'

export interface RecomputeResult {
  variables: Record<string, string>
  unsupportedFields: Set<string>
}

function formatComputedValue(value: ExprValue, type?: string, scale?: number): unknown {
  if (value === null) return null
  if (value instanceof Decimal) {
    if (type === 'integer') {
      return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
    }
    if (scale !== undefined && (type === 'money' || type === 'number')) {
      return value.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale)
    }
    return value.toString()
  }
  return value
}

export function recomputeGridRow(
  gridMeta: AdaptedGridMeta,
  row: Record<string, unknown>,
  headerCtx: Record<string, unknown> = {}
): { row: Record<string, unknown>; unsupportedCols: Set<string> } {
  const updated = { ...row }
  const unsupportedCols = new Set<string>()

  for (const col of gridMeta.columns) {
    if (!col.expression || col.pickerHdrId) continue
    const res = evaluateFormula(col.expression, { ...headerCtx, ...updated })
    if (res.ok) {
      updated[col.name] = formatComputedValue(res.value, col.type, col.scale)
    } else if (res.unsupported) {
      unsupportedCols.add(col.name)
    }
  }

  return { row: updated, unsupportedCols }
}

export function computeGridAggregateSum(rows: Array<Record<string, unknown>>, column: string): Decimal {
  let total = new Decimal(0)
  for (const row of rows) {
    const dec = toDecimal(row[column] as Cell)
    if (dec) {
      total = total.plus(dec)
    }
  }
  return total
}

/**
 * Full recompute order per docs/06:
 * 1. Grid row formulas
 * 2. Grid aggregates & Form variables (aggregate + field)
 * 3. Form formula fields
 * All arithmetic uses Decimal (never JS Number()).
 */
export function recomputeFormValues(
  meta: AdaptedFormMeta,
  header: Record<string, unknown>,
  grids: Record<string, AdaptedGridState>
): RecomputeResult {
  const unsupportedFields = new Set<string>()
  const variablesCtx: Record<string, unknown> = {}
  const variableStrings: Record<string, string> = {}

  // 1. Recompute grid row formulas & grid-level aggregate variables
  for (const [gridHdrId, gridMeta] of Object.entries(meta.grids)) {
    const gridState = grids[gridHdrId]
    if (!gridState) continue

    gridState.rows = gridState.rows.map((row) => {
      const { row: nextRow, unsupportedCols } = recomputeGridRow(gridMeta, row, header)
      unsupportedCols.forEach((colName) => unsupportedFields.add(`grids.${gridHdrId}.${colName}`))
      return nextRow
    })

    if (gridMeta.variables) {
      for (const v of gridMeta.variables) {
        if (v.kind === 'aggregate' && v.column && (!v.aggregate || v.aggregate === 'sum')) {
          const sum = computeGridAggregateSum(gridState.rows, v.column)
          variablesCtx[v.name] = sum
          variableStrings[v.name] = sum.toString()
        }
      }
    }
  }

  // 2. Compute form-level variables (aggregate + field)
  if (meta.variables) {
    for (const v of meta.variables) {
      if (v.kind === 'aggregate' && v.gridHdrId != null && v.column) {
        const gridState = grids[String(v.gridHdrId)]
        const sum = gridState ? computeGridAggregateSum(gridState.rows, v.column) : new Decimal(0)
        variablesCtx[v.name] = sum
        variableStrings[v.name] = sum.toString()
      } else if (v.kind === 'field' && v.from) {
        const fromVal = header[v.from]
        variablesCtx[v.name] = fromVal
        if (fromVal != null) variableStrings[v.name] = String(fromVal)
      }
    }
  }

  // 3. Evaluate form formula fields (preserving server values on unsupported functions)
  const evalCtx: Record<string, unknown> = { ...header, ...variablesCtx }
  for (const field of meta.formulaFields) {
    if (!field.name || !field.expression) continue
    const res = evaluateFormula(field.expression, evalCtx)
    if (res.ok) {
      const formatted = formatComputedValue(res.value, field.type, field.scale)
      header[field.name] = formatted
      evalCtx[field.name] = res.value
    } else if (res.unsupported) {
      unsupportedFields.add(`header.${field.name}`)
    }
  }

  return {
    variables: variableStrings,
    unsupportedFields,
  }
}

/**
 * Copy-by-name (case-insensitive) for picker selection per docs/06.
 * Copies only columns that exist in `allowedKeys`, returning the updated target
 * and the list of target keys modified (so clearing can clear the same set).
 */
export function applyPickToTarget(
  target: Record<string, unknown>,
  selectedRow: Record<string, unknown>,
  allowedKeys: string[]
): { updated: Record<string, unknown>; copiedKeys: string[] } {
  const allowedByLower = new Map<string, string>()
  for (const key of allowedKeys) {
    if (key) allowedByLower.set(key.toLowerCase(), key)
  }

  const updated = { ...target }
  const copiedKeys: string[] = []

  for (const [rawKey, val] of Object.entries(selectedRow)) {
    const matchedKey = allowedByLower.get(rawKey.toLowerCase())
    if (matchedKey) {
      updated[matchedKey] = val
      copiedKeys.push(matchedKey)
    }
  }

  return { updated, copiedKeys }
}

export interface ParsedValidationErrors {
  fieldErrors: Record<string, string>
  unmapped: string[]
  firstGridError: { gridHdrId: string; rowIndex: number; colName: string } | null
}

const GRID_PATH_RE = /^grids\.(\d+)\.rows\[(\d+)\]\.(.+)$/

export function parseValidationErrors(details: ErrorDetail[]): ParsedValidationErrors {
  const fieldErrors: Record<string, string> = {}
  const unmapped: string[] = []
  let firstGridError: ParsedValidationErrors['firstGridError'] = null

  for (const detail of details) {
    const msg = detail.problem || detail.code || 'Invalid value'
    if (detail.path) {
      fieldErrors[detail.path] = msg
      if (!firstGridError) {
        const match = detail.path.match(GRID_PATH_RE)
        if (match && match[1] && match[2] && match[3]) {
          firstGridError = {
            gridHdrId: match[1],
            rowIndex: Number(match[2]),
            colName: match[3],
          }
        }
      }
    } else if (detail.field) {
      fieldErrors[`header.${detail.field}`] = msg
    } else {
      unmapped.push(msg)
    }
  }

  return { fieldErrors, unmapped, firstGridError }
}

export function createIdempotencyTracker() {
  let lastHash: string | null = null
  let lastKey: string | null = null

  return {
    getKeyForPayload(payload: unknown): string {
      const hash = JSON.stringify(payload)
      if (hash === lastHash && lastKey) {
        return lastKey
      }
      lastHash = hash
      lastKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      return lastKey
    },
    reset() {
      lastHash = null
      lastKey = null
    },
  }
}
