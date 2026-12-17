import { describe, it, expect } from 'vitest'
import Decimal from 'decimal.js'
import { evaluateExpression, evaluateFormula } from '../lib/expr'

describe('Formula Evaluator', () => {
  it('evaluates basic arithmetic with Decimal precision (no float drift)', () => {
    const res = evaluateExpression('0.1 + 0.2', {})
    expect(res).toBeInstanceOf(Decimal)
    expect((res as Decimal).toString()).toBe('0.3')

    const total = evaluateExpression('(trans_qty * trans_price) - trans_discvalue', {
      trans_qty: '10',
      trans_price: '55000.50',
      trans_discvalue: '500.25',
    })
    expect((total as Decimal).toFixed(2)).toBe('549504.75')
  })

  it('matches identifiers case-insensitively', () => {
    const res = evaluateExpression('docQty * 2', { docqty: '12.5' })
    expect((res as Decimal).toString()).toBe('25')
  })

  it('evaluates conditional and logical expressions', () => {
    const res = evaluateExpression('x > 5 && y < 10 ? 10 : 20', { x: 10, y: 4 })
    expect((res as Decimal).toNumber()).toBe(10)

    const fallback = evaluateExpression('x > 50 || y == 4 ? 1 : 0', { x: 10, y: 4 })
    expect((fallback as Decimal).toNumber()).toBe(1)
  })

  it('returns null on division by zero or missing identifier', () => {
    expect(evaluateExpression('100 / 0', {})).toBeNull()
    expect(evaluateExpression('missing_field * 2', {})).toBeNull()
  })

  it('evaluates ISNA fallback', () => {
    const res = evaluateExpression('ISNA(missing_field, 42)', {})
    expect((res as Decimal).toNumber()).toBe(42)

    const present = evaluateExpression('ISNA(qty, 0)', { qty: '7' })
    expect((present as Decimal).toNumber()).toBe(7)
  })

  it('evaluates local date functions without timezone day shift', () => {
    expect(evaluateExpression('DATEADD(5, "2026-03-29")', {})).toBe('2026-04-03')
    expect(evaluateExpression('DATEADD(-1, "2026-01-01")', {})).toBe('2025-12-31')
    expect(evaluateExpression('FDOM("2026-03-29")', {})).toBe('2026-03-01')
    expect(evaluateExpression('EDOM("2026-02-10")', {})).toBe('2026-02-28')
    expect((evaluateExpression('YEAR("2026-03-29")', {}) as Decimal).toNumber()).toBe(2026)
    expect((evaluateExpression('MONTH("2026-03-29")', {}) as Decimal).toNumber()).toBe(3)
    expect(String(evaluateExpression('TODAY()', {}))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(String(evaluateExpression('NOW()', {}))).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  })

  it('evaluates allowlisted Math functions via Decimal', () => {
    expect((evaluateExpression('Math.round(10.5)', {}) as Decimal).toString()).toBe('11')
    expect((evaluateExpression('Math.floor(10.9)', {}) as Decimal).toString()).toBe('10')
    expect((evaluateExpression('Math.ceil(10.1)', {}) as Decimal).toString()).toBe('11')
    expect((evaluateExpression('Math.abs(-25.5)', {}) as Decimal).toString()).toBe('25.5')
    expect((evaluateExpression('Math.max(1, 5, 3)', {}) as Decimal).toString()).toBe('5')
    expect((evaluateExpression('Math.min(1, 5, 3)', {}) as Decimal).toString()).toBe('1')
  })

  it('marks unknown functions like MULTIDISC and VATPERCENT as unsupported', () => {
    const res1 = evaluateFormula('MULTIDISC(trans_total, "10+5")', { trans_total: '1000' })
    expect(res1).toEqual({ ok: false, unsupported: true, fn: 'MULTIDISC' })

    const res2 = evaluateFormula('VATPERCENT(doc_date)', { doc_date: '2026-03-29' })
    expect(res2).toEqual({ ok: false, unsupported: true, fn: 'VATPERCENT' })
  })

  it('blocks unsafe expressions', () => {
    expect(evaluateExpression('constructor.constructor("return process")()', {})).toBeNull()
    expect(evaluateExpression('__proto__.polluted', {})).toBeNull()
    expect(evaluateExpression('Math.random()', {})).toBeNull()
  })
})
