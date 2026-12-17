import type { FormMeta } from '../schemas/form'
import type { GridVariable } from '../schemas/grid'
import {
  normalizeColumnType,
  type AdaptedColumn,
  type AdaptedCommand,
  type NormalizedColumnType,
} from './browser'

export interface AdaptedField {
  name: string
  caption: string
  widget?: string
  type: NormalizedColumnType
  dataType?: string
  hidden: boolean
  readonly: boolean
  update: boolean
  inlineWithPrevious: boolean
  isId: boolean
  scale?: number
  width?: number
  pickerCode?: string | null
  pickerHdrId?: number | null
  gridCode?: string | null
  gridHdrId?: number | null
  saveWithForm?: boolean | null
  expression?: string | null
  text?: string | null
  [key: string]: unknown
}

export interface AdaptedGridMeta {
  hdrId: number
  caption: string
  rowKey: string
  parentField?: string | null
  rowNumberField?: string | null
  canAddRemove: boolean
  saveWithForm: boolean
  columns: AdaptedColumn[]
  visibleColumns: AdaptedColumn[]
  variables?: GridVariable[]
}

export interface AdaptedTab {
  caption?: string
  fields: AdaptedField[]
}

export interface AdaptedVariable {
  name: string
  kind?: string | null
  gridHdrId?: number | null
  aggregate?: string | null
  column?: string | null
  from?: string | null
}

export interface AdaptedFormMeta {
  hdrId: number
  caption: string
  schemaVersion: string
  idField: string
  titleFields?: string[]
  canSave: boolean
  docHeader: boolean
  journalView: boolean
  tabs: AdaptedTab[]
  variables?: AdaptedVariable[]
  grids: Record<string, AdaptedGridMeta>
  commands: AdaptedCommand[]
  fieldMap: Map<string, AdaptedField>
  updatableFields: string[]
  formulaFields: AdaptedField[]
}

export function adaptFormMeta(meta: FormMeta): AdaptedFormMeta {
  const fieldMap = new Map<string, AdaptedField>()
  const updatableFields: string[] = []
  const formulaFields: AdaptedField[] = []
  const idFieldLower = meta.idField.toLowerCase()

  const tabs: AdaptedTab[] = meta.tabs.map((tab) => {
    const fields: AdaptedField[] = tab.fields.map((field) => {
      const name = field.name ?? ''
      const adaptedField: AdaptedField = {
        ...field,
        name,
        caption: field.caption ?? '',
        type: normalizeColumnType(field.type),
        hidden: field.hidden === true,
        readonly: field.readonly === true,
        update: field.update === true,
        inlineWithPrevious: field.inlineWithPrevious === true,
        isId: field.isId === true || (!!name && name.toLowerCase() === idFieldLower),
      }
      if (adaptedField.name) {
        fieldMap.set(adaptedField.name.toLowerCase(), adaptedField)
        if (adaptedField.update && !adaptedField.isId) {
          updatableFields.push(adaptedField.name)
        }
        if (adaptedField.widget === 'formula' || (adaptedField.expression && !adaptedField.pickerHdrId)) {
          formulaFields.push(adaptedField)
        }
      }
      return adaptedField
    })
    return { caption: tab.caption ?? tab.name ?? 'General', fields }
  })

  const grids: Record<string, AdaptedGridMeta> = {}
  if (meta.grids) {
    for (const [gridHdrId, gridMeta] of Object.entries(meta.grids)) {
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
      grids[gridHdrId] = {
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
  }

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
    idField: meta.idField,
    titleFields: meta.titleFields,
    canSave: meta.canSave !== false,
    docHeader: meta.docHeader === true,
    journalView: meta.journalView === true,
    tabs,
    variables: meta.variables,
    grids,
    commands,
    fieldMap,
    updatableFields,
    formulaFields,
  }
}
