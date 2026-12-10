import type { BrowserMeta } from '../schemas/browser'

export interface AdaptedBrowserMeta extends BrowserMeta {
  visibleColumns: BrowserMeta['columns']
  visibleFilters: NonNullable<BrowserMeta['filters']>
}

export function adaptBrowserMeta(meta: BrowserMeta): AdaptedBrowserMeta {
  const visibleColumns = meta.columns.filter((c) => c.hidden !== true)
  const filters = meta.filters ?? []
  const visibleFilters = filters.filter((f) => f.hidden !== true)

  return {
    ...meta,
    columns: meta.columns,
    visibleColumns,
    filters,
    visibleFilters,
  }
}
