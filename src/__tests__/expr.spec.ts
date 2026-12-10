import { describe, it, expect } from 'vitest'
import { evaluateExpression } from '../lib/expr'
import Decimal from 'decimal.js'

describe('Formula Evaluator', () => {
  it('evaluates basic arithmetic correctly', () => {
    const res = evaluateExpression('trans_qty * trans_price', { trans_qty: 10, trans_price: 55000 })
    expect(res).toBeInstanceOf(Decimal)
    expect((res as Decimal).toNumber()).toBe(550000)
  })

  it('evaluates conditional expressions', () => {
    const res = evaluateExpression('x > 5 ? 10 : 20', { x: 10 })
    expect(res).toBeInstanceOf(Decimal)
    expect((res as Decimal).toNumber()).toBe(10)
  })

  it('blocks unsafe expressions', () => {
    const res = evaluateExpression('constructor.constructor("return process")()', {})
    expect(res).toBeNull()
  })
})
