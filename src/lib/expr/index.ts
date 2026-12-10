import jsep from 'jsep'
import Decimal from 'decimal.js'
import { addDays, startOfMonth, endOfMonth, getYear, getMonth, parseISO } from 'date-fns'

export function evaluateExpression(expr: string, context: Record<string, any>): Decimal | string | boolean | null {
  if (!expr) return null

  try {
    // Security check against hostile injection
    if (/constructor|__proto__|process|eval|Function/i.test(expr)) {
      console.warn('Blocked potentially unsafe expression:', expr)
      return null
    }

    const ast = jsep(expr)
    return evalNode(ast, context)
  } catch (err) {
    console.warn('Error evaluating expression:', expr, err)
    return null
  }
}

function evalNode(node: any, ctx: Record<string, any>): any {
  if (!node) return null

  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'number' ? new Decimal(node.value) : node.value

    case 'Identifier': {
      const name = node.name.toLowerCase()
      for (const [k, v] of Object.entries(ctx)) {
        if (k.toLowerCase() === name) {
          if (v instanceof Decimal) return v
          if (typeof v === 'number' || typeof v === 'string') {
            const dec = new Decimal(v === '' || v === null ? 0 : v)
            return dec.isNaN() ? v : dec
          }
          return v
        }
      }
      return new Decimal(0)
    }

    case 'BinaryExpression': {
      const left = evalNode(node.left, ctx)
      const right = evalNode(node.right, ctx)

      const leftDec = left instanceof Decimal ? left : new Decimal(left ?? 0)
      const rightDec = right instanceof Decimal ? right : new Decimal(right ?? 0)

      if (leftDec.isNaN() || rightDec.isNaN()) return null

      switch (node.operator) {
        case '+':
          return leftDec.plus(rightDec)
        case '-':
          return leftDec.minus(rightDec)
        case '*':
          return leftDec.times(rightDec)
        case '/':
          if (rightDec.isZero()) return null
          return leftDec.dividedBy(rightDec)
        case '%':
          return leftDec.modulo(rightDec)
        case '==':
          return leftDec.eq(rightDec)
        case '!=':
          return !leftDec.eq(rightDec)
        case '<':
          return leftDec.lt(rightDec)
        case '<=':
          return leftDec.lte(rightDec)
        case '>':
          return leftDec.gt(rightDec)
        case '>=':
          return leftDec.gte(rightDec)
        default:
          return null
      }
    }

    case 'UnaryExpression': {
      const arg = evalNode(node.argument, ctx)
      const dec = arg instanceof Decimal ? arg : new Decimal(arg ?? 0)
      if (node.operator === '-') return dec.negated()
      if (node.operator === '!') return !arg
      return null
    }

    case 'ConditionalExpression': {
      const test = evalNode(node.test, ctx)
      return test ? evalNode(node.consequent, ctx) : evalNode(node.alternate, ctx)
    }

    case 'CallExpression': {
      const calleeName = node.callee.type === 'Identifier' ? node.callee.name.toUpperCase() : ''
      const args = node.args.map((arg: any) => evalNode(arg, ctx))

      if (calleeName === 'TODAY') {
        return new Date().toISOString().split('T')[0]
      }
      if (calleeName === 'NOW') {
        return new Date().toISOString()
      }
      if (calleeName === 'DATEADD') {
        const days = Number(args[0])
        const dateStr = String(args[1])
        const parsed = parseISO(dateStr)
        return addDays(parsed, days).toISOString().split('T')[0]
      }
      if (calleeName === 'FDOM') {
        const parsed = parseISO(String(args[0]))
        return startOfMonth(parsed).toISOString().split('T')[0]
      }
      if (calleeName === 'EDOM') {
        const parsed = parseISO(String(args[0]))
        return endOfMonth(parsed).toISOString().split('T')[0]
      }
      if (calleeName === 'ISNA') {
        const val = args[0]
        const fallback = args[1]
        if (val === null || val === undefined || val === '' || (val instanceof Decimal && val.isNaN())) {
          return fallback
        }
        return val
      }

      if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'Math') {
        const method = node.callee.property.name
        const numArgs = args.map((a: any) => (a instanceof Decimal ? a.toNumber() : Number(a)))
        if (typeof (Math as any)[method] === 'function') {
          return new Decimal((Math as any)[method](...numArgs))
        }
      }

      return null
    }

    default:
      return null
  }
}
