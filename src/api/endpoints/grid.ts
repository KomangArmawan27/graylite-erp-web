import { z } from 'zod'
import { apiClient } from '../client'
import { GridMetaSchema, type GridMeta } from '../schemas/grid'
import { normalizeColumnType, type AdaptedColumn } from '../adapters/browser'
import type { AdaptedGridMeta } from '../adapters/form'

const GridRowsResponseSchema = z
  .object({
    items: z.array(z.record(z.string(), z.unknown())),
  })
  .passthrough()

export function adaptStandaloneGridMeta(gridMeta: GridMeta): AdaptedGridMeta {
  const columns: AdaptedColumn[] = gridMeta.columns.map((col) => ({
    ...col,
    name: col.name,
    caption: col.caption ?? '',
    type: normalizeColumnType(col.type),
    hidden: col.hidden === true,
    readonly: col.readonly === true,
    update: col.update === true,
    widget: col.widget ?? (col.expression && !col.pickerHdrId ? 'formula' : undefined),
  }))

  return {
    hdrId: gridMeta.hdrId,
    caption: gridMeta.caption,
    rowKey: gridMeta.rowKey,
    parentField: gridMeta.parentField,
    rowNumberField: gridMeta.rowNumberField,
    canAddRemove: gridMeta.canAddRemove !== false,
    saveWithForm: gridMeta.saveWithForm === true,
    columns,
    visibleColumns: columns.filter((c) => !c.hidden),
    variables: gridMeta.variables,
  }
}

export async function getGridMeta(hdrId: number): Promise<AdaptedGridMeta> {
  const res = await apiClient.get(`/meta/grid/${hdrId}`)
  return adaptStandaloneGridMeta(GridMetaSchema.parse(res.data))
}

export async function getGridRows(
  hdrId: number,
  parentId?: string | number | null
): Promise<{ items: Array<Record<string, unknown>> }> {
  const params: Record<string, unknown> = {}
  if (parentId !== undefined && parentId !== null && String(parentId).trim() !== '') {
    params.parentId = parentId
  }
  const res = await apiClient.get(`/grids/${hdrId}/rows`, { params })
  return GridRowsResponseSchema.parse(res.data)
}
