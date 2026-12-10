import type { AdaptedFormMeta } from '../../api/adapters/form'

export function buildSavePayload(
  meta: AdaptedFormMeta,
  headerValues: Record<string, any>,
  gridsState: Record<string, { rows: Array<Record<string, any>>; deleted?: number[] }>
) {
  const header: Record<string, any> = {}

  for (const [name, field] of meta.fieldMap.entries()) {
    if (field.update && name !== meta.idField.toLowerCase()) {
      const val = headerValues[field.name!]
      if (val !== undefined) {
        header[field.name!] = val === '' ? null : val
      }
    }
  }

  const parentId = headerValues[meta.idField] !== undefined ? headerValues[meta.idField] : null

  const grids: Record<string, { rows: Array<Record<string, any>>; deleted?: number[] }> = {}

  if (meta.grids) {
    for (const [gridHdrId, gridMeta] of Object.entries(meta.grids)) {
      if (gridMeta.saveWithForm) {
        const gridState = gridsState[gridHdrId] || { rows: [], deleted: [] }
        const rows = gridState.rows.map((row, idx) => {
          const cleanRow: Record<string, any> = {}
          if (row[gridMeta.rowKey] !== undefined && row[gridMeta.rowKey] !== null && row[gridMeta.rowKey] !== '') {
            cleanRow[gridMeta.rowKey] = row[gridMeta.rowKey]
          }
          if (gridMeta.parentField) {
            cleanRow[gridMeta.parentField] = parentId ?? row[gridMeta.parentField] ?? null
          }
          if (gridMeta.rowNumberField) {
            cleanRow[gridMeta.rowNumberField] = idx + 1
          }
          for (const col of gridMeta.columns) {
            if (col.name && col.name !== gridMeta.parentField && col.name !== gridMeta.rowNumberField && (col.update === true || col.widget === 'formula')) {
              const val = row[col.name]
              if (val !== undefined) {
                cleanRow[col.name] = val === '' ? null : val
              }
            }
          }
          return cleanRow
        })

        grids[gridHdrId] = {
          rows,
          deleted: gridState.deleted ?? [],
        }
      }
    }
  }

  return {
    schemaVersion: meta.schemaVersion,
    header,
    grids,
  }
}
