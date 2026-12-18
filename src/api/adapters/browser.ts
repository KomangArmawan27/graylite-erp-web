import Decimal from 'decimal.js'
import type { BrowserMeta, LayoutMeta } from '../schemas/browser'
import { evaluateExpression } from '../../lib/expr'

export type NormalizedColumnType =
  | 'text'
  | 'integer'
  | 'number'
  | 'money'
  | 'date'
  | 'datetime'
  | 'boolean'
  | 'image'
  | 'document'

const KNOWN_TYPES = new Set<NormalizedColumnType>([
  'text',
  'integer',
  'number',
  'money',
  'date',
  'datetime',
  'boolean',
  'image',
  'document',
])

export function normalizeColumnType(rawType?: string): NormalizedColumnType {
  const lower = (rawType ?? 'text').toLowerCase() as NormalizedColumnType
  if (KNOWN_TYPES.has(lower)) {
    return lower
  }
  if (import.meta.env.DEV && rawType) {
    console.warn(`Unknown column type "${rawType}", falling back to "text"`)
  }
  return 'text'
}

export interface AdaptedColumn {
  name: string
  caption: string
  widget?: string
  type: NormalizedColumnType
  hidden: boolean
  readonly: boolean
  update: boolean
  scale?: number
  width?: number
  pickerHdrId?: number | null
  pickerCode?: string | null
  expression?: string | null
  [key: string]: unknown
}

export interface AdaptedFilter {
  name: string
  label: string
  type: string
  hidden: boolean
  required: boolean
  default: string | null
  [key: string]: unknown
}

export interface ResolvedBrowserLayout {
  title: string | null
  date: string | null
  subtitle: string | null
  badge: string[]
  metrics: string[]
  details: string[]
}

export interface AdaptedCommand {
  id: number
  name: string
  confirm: string | null
  order: number
}

export interface AdaptedBrowserMeta {
  hdrId: number
  caption: string
  schemaVersion: string
  rowKey: string
  dateColumn?: string | null
  detailHdrId: number | null
  canAdd?: boolean
  canRemove?: boolean
  columns: AdaptedColumn[]
  visibleColumns: AdaptedColumn[]
  columnMap: Map<string, AdaptedColumn>
  filters: AdaptedFilter[]
  visibleFilters: AdaptedFilter[]
  layout: ResolvedBrowserLayout
  commands: AdaptedCommand[]
}

function resolveFilterDefault(
  rawDefault: string | number | boolean | null | undefined,
  defaultExpression?: string | null
): string | null {
  if (typeof rawDefault === 'number') {
    return Number.isFinite(rawDefault) ? String(rawDefault) : null
  }
  if (typeof rawDefault === 'boolean') {
    return String(rawDefault)
  }

  const trimmedDefault = typeof rawDefault === 'string' ? rawDefault.trim() : ''
  const trimmedExpr = defaultExpression?.trim() ?? ''
  const candidate = trimmedDefault || trimmedExpr
  if (!candidate) return null

  if (/^\d{4}-\d{2}-\d{2}/.test(candidate)) {
    return candidate
  }

  const evaluated = evaluateExpression(candidate, {})
  if (evaluated instanceof Decimal) return evaluated.toString()
  if (typeof evaluated === 'boolean') return String(evaluated)
  if (typeof evaluated === 'string' && evaluated.length > 0) return evaluated

  if (trimmedDefault && !trimmedDefault.includes('(')) {
    return trimmedDefault
  }
  return null
}

function resolveLayout(
  rawLayout: LayoutMeta | null | undefined,
  visibleColumns: AdaptedColumn[],
  dateColumn?: string | null
): ResolvedBrowserLayout {
  const visibleNames = new Set(visibleColumns.map((c) => c.name))
  const pickValid = (name?: string | null) => (name && visibleNames.has(name) ? name : null)

  let title = pickValid(rawLayout?.title)
  if (!title) {
    const preferred = visibleColumns.find(
      (c) => c.name === 'doc_no' || c.name.endsWith('_no') || c.name.endsWith('_code')
    )
    const firstText = visibleColumns.find((c) => c.type === 'text')
    title = preferred?.name ?? firstText?.name ?? visibleColumns[0]?.name ?? null
  }

  let date = pickValid(rawLayout?.date)
  if (!date) {
    const dc = pickValid(dateColumn)
    const firstDate = visibleColumns.find((c) => c.type === 'date' || c.type === 'datetime')
    date = dc ?? firstDate?.name ?? null
  }

  let subtitle = pickValid(rawLayout?.subtitle)
  if (!subtitle && !rawLayout?.subtitle) {
    const candidates = visibleColumns.filter(
      (c) => c.type === 'text' && c.name !== title && c.name !== date
    )
    if (candidates.length > 0) {
      const widest = [...candidates].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]
      subtitle = widest?.name ?? null
    }
  }

  const used = new Set<string>([title, date, subtitle].filter(Boolean) as string[])

  let badge = (rawLayout?.badge ?? []).filter((n) => visibleNames.has(n))
  if (badge.length === 0 && !rawLayout?.badge) {
    badge = visibleColumns
      .filter((c) => !used.has(c.name) && /state|status|flow/i.test(c.name))
      .map((c) => c.name)
  }
  badge.forEach((n) => used.add(n))

  let metrics = (rawLayout?.metrics ?? []).filter((n) => visibleNames.has(n))
  if (metrics.length === 0 && !rawLayout?.metrics) {
    metrics = visibleColumns
      .filter(
        (c) =>
          !used.has(c.name) &&
          (c.type === 'money' || c.type === 'number' || c.type === 'integer') &&
          !c.name.endsWith('_id')
      )
      .slice(0, 3)
      .map((c) => c.name)
  }
  metrics.forEach((n) => used.add(n))

  const configuredDetails = (rawLayout?.details ?? []).filter((n) => visibleNames.has(n) && !used.has(n))
  const detailSet = new Set(configuredDetails)
  const extraDetails = visibleColumns
    .filter((c) => !used.has(c.name) && !detailSet.has(c.name))
    .map((c) => c.name)
  const details = [...configuredDetails, ...extraDetails]

  return { title, date, subtitle, badge, metrics, details }
}

export function adaptBrowserMeta(meta: BrowserMeta): AdaptedBrowserMeta {
  const columns: AdaptedColumn[] = meta.columns.map((c) => ({
    ...c,
    name: c.name,
    caption: c.caption ?? '',
    type: normalizeColumnType(c.type),
    hidden: c.hidden === true,
    readonly: c.readonly === true,
    update: c.update === true,
  }))

  const visibleColumns = columns.filter((c) => !c.hidden)
  const columnMap = new Map<string, AdaptedColumn>(columns.map((c) => [c.name, c]))

  const filters: AdaptedFilter[] = (meta.filters ?? []).map((f) => ({
    ...f,
    name: f.name,
    label: f.label,
    type: f.type,
    hidden: f.hidden === true,
    required: f.required === true,
    default: resolveFilterDefault(f.default, f.defaultExpression),
  }))
  const visibleFilters = filters.filter((f) => !f.hidden)
  const layout = resolveLayout(meta.layout, visibleColumns, meta.dateColumn)

  const commands: AdaptedCommand[] = (meta.commands ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name,
      confirm: c.confirm ?? null,
      order: c.order ?? 0,
    }))
    .sort((a, b) => a.order - b.order)

  return {
    hdrId: meta.hdrId,
    caption: meta.caption,
    schemaVersion: meta.schemaVersion,
    rowKey: meta.rowKey,
    dateColumn: meta.dateColumn,
    detailHdrId: meta.detailHdrId ?? null,
    canAdd: meta.canAdd,
    canRemove: meta.canRemove,
    columns,
    visibleColumns,
    columnMap,
    filters,
    visibleFilters,
    layout,
    commands,
  }
}
