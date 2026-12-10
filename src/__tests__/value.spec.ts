import { describe, it, expect } from 'vitest'
import { toDecimal, toDisplay } from '../api/adapters/value'

describe('Value Adapter and Formatting', () => {
  it('converts valid strings and numbers to Decimal', () => {
    const dec = toDecimal('550000.00000000')
    expect(dec?.toNumber()).toBe(550000)
  })

  it('formats money with scale and en-US grouping', () => {
    const formatted = toDisplay('550000.0000', 'money', 2)
    expect(formatted).toBe('550,000.00')
  })

  it('formats dates correctly', () => {
    const dateFormatted = toDisplay('2026-03-29', 'date', 0)
    expect(dateFormatted).toBe('29-03-2026')
  })
})
