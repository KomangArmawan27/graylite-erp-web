import Decimal from 'decimal.js'
import { parseISO, format } from 'date-fns'

export type Cell = string | number | boolean | null

export function toDecimal(value: Cell): Decimal | null {
  if (value === null || value === undefined || value === '') return null
  try {
    const valToUse = typeof value === 'boolean' ? (value ? 1 : 0) : value
    return new Decimal(valToUse as any)
  } catch {
    return null
  }
}

export function toDisplay(value: Cell, type: string, scale: number = 2): string {
  if (value === null || value === undefined || value === '') return ''
  if (type === 'integer') {
    return String(value)
  }
  if (type === 'number' || type === 'money') {
    const dec = toDecimal(value)
    if (!dec) return String(value)
    const fixed = dec.toFixed(scale)
    const parts = fixed.split('.')
    parts[0] = parts[0]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    return parts.join('.')
  }
  if (type === 'date') {
    try {
      const parsed = parseISO(String(value))
      if (!isNaN(parsed.getTime())) {
        return format(parsed, 'dd-MM-yyyy')
      }
    } catch {}
    return String(value)
  }
  if (type === 'datetime') {
    try {
      const parsed = parseISO(String(value))
      if (!isNaN(parsed.getTime())) {
        return format(parsed, 'dd-MM-yyyy HH:mm')
      }
    } catch {}
    return String(value)
  }
  if (type === 'boolean') {
    return value ? 'Yes' : 'No'
  }
  return String(value)
}
