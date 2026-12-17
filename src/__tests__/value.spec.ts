import { describe, it, expect } from 'vitest'
import { toDecimal, toDisplay } from '../api/adapters/value'

describe('Value Adapter and Formatting', () => {
  it('converts valid strings, scientific notation, and numbers to Decimal', () => {
    expect(toDecimal('550000.00000000')?.toString()).toBe('550000')
    expect(toDecimal('0E-17')?.toFixed(2)).toBe('0.00')
    expect(toDecimal('0.00000000000000000')?.toFixed(2)).toBe('0.00')
    expect(toDecimal('')).toBeNull()
    expect(toDecimal(null)).toBeNull()
  })

  it('formats money and numbers with scale and en-US grouping', () => {
    expect(toDisplay('550000.00000000', 'money', 2)).toBe('550,000.00')
    expect(toDisplay('-1234567.895', 'money', 2)).toBe('-1,234,567.90')
    expect(toDisplay('0E-17', 'money', 2)).toBe('0.00')
    expect(toDisplay(null, 'money', 2)).toBe('')
  })

  it('formats integers and booleans', () => {
    expect(toDisplay(42, 'integer', 0)).toBe('42')
    expect(toDisplay(true, 'boolean', 0)).toBe('Yes')
    expect(toDisplay(false, 'boolean', 0)).toBe('No')
  })

  it('formats local date-only and datetime values without day shift (including SQL space timestamps)', () => {
    expect(toDisplay('2026-03-29', 'date', 0)).toBe('29-03-2026')
    expect(toDisplay('2026-01-01', 'date', 0)).toBe('01-01-2026')
    expect(toDisplay('2026-03-29T09:15:00', 'datetime', 0)).toBe('29-03-2026 09:15')
    expect(toDisplay('2026-12-17 12:16:33.207000', 'datetime', 0)).toBe('17-12-2026 12:16')
  })
})
