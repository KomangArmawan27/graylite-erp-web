import jsep from 'jsep'
import Decimal from 'decimal.js'
import {
  addDays,
  startOfMonth,
  endOfMonth,
  getYear,
  getMonth,
  parse,
  parseISO,
  format,
  isValid,
} from 'date-fns'

export type ExprValue = Decimal | string | boolean | null

export type FormulaResult =
  | { ok: true; value: ExprValue }
  | { ok: false; unsupported: true; fn: string }
  | { ok: false; unsupported: false }

const ALLOWED_MATH_METHODS = new Set(['round', 'floor', 'ceil', 'max', 'min', 'abs'])
const UNSAFE_PATTERN = /\b(constructor|__proto__|prototype|process|eval|Function|window|globalThis)\b/i

class UnsupportedFunctionError extends Error {
  fn: string
  constructor(fn: string) {
    super(`Unsupported function: ${fn}`)
    this.fn = fn
  }
}

function parseLocalDate(input: unknown): Date | null {
  if (input instanceof Date) {
    return isValid(input) ? input : null
  }
  if (typeof input !== 'string' || !input.trim()) return null
  const trimmed = input.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = parse(trimmed, 'yyyy-MM-dd', new Date())
    return isValid(d) ? d : null
  }
  const d = parseISO(trimmed)
  return isValid(d) ? d : null
}

function toDecimalValue(val: unknown): Decimal | null {
  if (val instanceof Decimal) {
    return val.isNaN() || !val.isFinite() ? null : val
  }
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return null
  }
  try {
    const dec = new Decimal(String(val))
    return dec.isNaN() || !dec.isFinite() ? null : dec
  } catch {
    return null
  }
}

export function evaluateFormula(expr: string, context: Record<string, unknown>): FormulaResult {
  if (!expr || !expr.trim()) return { ok: true, value: null }

  if (UNSAFE_PATTERN.test(expr)) {
    if (import.meta.env.DEV) {
      console.warn('Blocked potentially unsafe expression:', expr)
    }
    return { ok: false, unsupported: false }
  }

  try {
    const ast = jsep(expr)
    const value = evalNode(ast, context)
    return { ok: true, value }
  } catch (err) {
    if (err instanceof UnsupportedFunctionError) {
      if (import.meta.env.DEV) {
        console.warn(`Unsupported formula function "${err.fn}" in expression:`, expr)
      }
      return { ok: false, unsupported: true, fn: err.fn }
    }
    if (import.meta.env.DEV) {
      console.warn('Error evaluating expression:', expr, err)
    }
    return { ok: false, unsupported: false }
  }
}

export function evaluateExpression(expr: string, context: Record<string, unknown>): ExprValue {
  const result = evaluateFormula(expr, context)
  return result.ok ? result.value : null
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function evalNode(node: any, ctx: Record<string, unknown>): ExprValue {
  if (!node) return null

  switch (node.type) {
    case 'Literal': {
      if (typeof node.value === 'number') return new Decimal(node.value)
      if (typeof node.value === 'string' || typeof node.value === 'boolean') return node.value
      return null
    }

    case 'Identifier': {
      const name = String(node.name).toLowerCase()
      for (const [k, v] of Object.entries(ctx)) {
        if (k.toLowerCase() === name) {
          if (v === null || v === undefined || v === '') return null
          if (v instanceof Decimal) return v.isNaN() ? null : v
          if (typeof v === 'boolean') return v
          if (typeof v === 'number') {
            return Number.isFinite(v) ? new Decimal(v) : null
          }
          if (typeof v === 'string') {
            const dec = toDecimalValue(v)
            return dec ?? v
          }
          return null
        }
      }
      return null
    }

    case 'LogicalExpression': {
      const left = evalNode(node.left, ctx)
      if (node.operator === '&&') {
        return left ? evalNode(node.right, ctx) : false
      }
      if (node.operator === '||') {
        return left ? left : evalNode(node.right, ctx)
      }
      return null
    }

    case 'BinaryExpression': {
      if (node.operator === '&&') {
        const left = evalNode(node.left, ctx)
        return left ? evalNode(node.right, ctx) : false
      }
      if (node.operator === '||') {
        const left = evalNode(node.left, ctx)
        return left ? left : evalNode(node.right, ctx)
      }

      const left = evalNode(node.left, ctx)
      const right = evalNode(node.right, ctx)

      if (left === null || right === null) return null

      // String equality support
      if ((node.operator === '==' || node.operator === '!=') && (typeof left === 'string' || typeof right === 'string')) {
        const eq = String(left) === String(right)
        return node.operator === '==' ? eq : !eq
      }

      const leftDec = toDecimalValue(left)
      const rightDec = toDecimalValue(right)
      if (!leftDec || !rightDec) return null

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
          if (rightDec.isZero()) return null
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
      if (node.operator === '!') return !arg
      if (node.operator === '-') {
        const dec = toDecimalValue(arg)
        return dec ? dec.negated() : null
      }
      if (node.operator === '+') {
        return toDecimalValue(arg)
      }
      return null
    }

    case 'ConditionalExpression': {
      const test = evalNode(node.test, ctx)
      const isTruthy = test instanceof Decimal ? !test.isZero() : Boolean(test)
      return isTruthy ? evalNode(node.consequent, ctx) : evalNode(node.alternate, ctx)
    }

    case 'CallExpression': {
      const args: ExprValue[] = (node.arguments ?? node.args ?? []).map((arg: unknown) => evalNode(arg, ctx))

      if (node.callee.type === 'MemberExpression') {
        if (
          node.callee.object?.type === 'Identifier' &&
          node.callee.object.name === 'Math' &&
          node.callee.property?.type === 'Identifier' &&
          ALLOWED_MATH_METHODS.has(node.callee.property.name)
        ) {
          const method = node.callee.property.name as string
          const decArgs = args.map((a) => toDecimalValue(a))
          if (decArgs.length === 0 || decArgs.some((d) => d === null)) return null
          const validArgs = decArgs as Decimal[]
          switch (method) {
            case 'round':
              return validArgs[0]!.toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
            case 'floor':
              return validArgs[0]!.floor()
            case 'ceil':
              return validArgs[0]!.ceil()
            case 'abs':
              return validArgs[0]!.abs()
            case 'max':
              return Decimal.max(...validArgs)
            case 'min':
              return Decimal.min(...validArgs)
          }
        }
        throw new UnsupportedFunctionError('member_call')
      }

      if (node.callee.type !== 'Identifier') {
        throw new UnsupportedFunctionError('unknown')
      }

      const calleeName = String(node.callee.name).toUpperCase()

      switch (calleeName) {
        case 'TODAY':
          return format(new Date(), 'yyyy-MM-dd')

        case 'NOW':
          return format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")

        case 'DATEADD': {
          const daysDec = toDecimalValue(args[0])
          const baseDate = parseLocalDate(args[1])
          if (!daysDec || !baseDate) return null
          return format(addDays(baseDate, daysDec.toNumber()), 'yyyy-MM-dd')
        }

        case 'FDOM': {
          const baseDate = parseLocalDate(args[0])
          if (!baseDate) return null
          return format(startOfMonth(baseDate), 'yyyy-MM-dd')
        }

        case 'EDOM': {
          const baseDate = parseLocalDate(args[0])
          if (!baseDate) return null
          return format(endOfMonth(baseDate), 'yyyy-MM-dd')
        }

        case 'YEAR': {
          const baseDate = parseLocalDate(args[0])
          if (!baseDate) return null
          return new Decimal(getYear(baseDate))
        }

        case 'MONTH': {
          const baseDate = parseLocalDate(args[0])
          if (!baseDate) return null
          return new Decimal(getMonth(baseDate) + 1)
        }

        case 'ISNA': {
          const val = args[0] ?? null
          const fallback = args[1] ?? null
          if (
            val === null ||
            val === undefined ||
            val === '' ||
            (val instanceof Decimal && (val.isNaN() || !val.isFinite()))
          ) {
            return fallback
          }
          return val
        }

        default:
          throw new UnsupportedFunctionError(calleeName)
      }
    }

    default:
      return null
  }
}
