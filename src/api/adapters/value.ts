import Decimal from 'decimal.js'
import { parse, parseISO, format, isValid } from 'date-fns'

export type Cell = string | number | boolean | null | undefined

export function toDecimal(value: Cell): Decimal | null {
  if (value === null || value === undefined || value === '') return null
  try {
    const valToUse = typeof value === 'boolean' ? (value ? 1 : 0) : String(value).trim()
    if (valToUse === '') return null
    const dec = new Decimal(valToUse)
    return dec.isNaN() || !dec.isFinite() ? null : dec
  } catch {
    return null
  }
}

function parseLocalDateValue(str: string): Date | null {
  const trimmed = str.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = parse(trimmed, 'yyyy-MM-dd', new Date())
    return isValid(parsed) ? parsed : null
  }
  // Normalize SQL timestamps with space separator (e.g. "2026-12-17 12:16:33.207000")
  const normalized = trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T')
  const parsed = parseISO(normalized)
  return isValid(parsed) ? parsed : null
}

export function toDisplay(value: Cell, type: string, scale: number = 2): string {
  if (value === null || value === undefined || value === '') return ''

  if (type === 'integer') {
    const dec = toDecimal(value)
    return dec ? dec.toFixed(0) : String(value)
  }

  if (type === 'number' || type === 'money') {
    const dec = toDecimal(value)
    if (!dec) return String(value)
    const fixed = dec.toFixed(scale, Decimal.ROUND_HALF_UP)
    const isNegative = fixed.startsWith('-')
    const unsigned = isNegative ? fixed.slice(1) : fixed
    const parts = unsigned.split('.')
    parts[0] = parts[0]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return `${isNegative ? '-' : ''}${parts.join('.')}`
  }

  if (type === 'date') {
    const parsed = parseLocalDateValue(String(value))
    return parsed ? format(parsed, 'dd-MM-yyyy') : String(value)
  }

  if (type === 'datetime') {
    const parsed = parseLocalDateValue(String(value))
    return parsed ? format(parsed, 'dd-MM-yyyy HH:mm') : String(value)
  }

  if (type === 'boolean') {
    return value ? 'Yes' : 'No'
  }

  return String(value)
}
