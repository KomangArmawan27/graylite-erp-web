import type { FormMeta, FieldType } from '../schemas/form'

export interface AdaptedFormMeta extends FormMeta {
  fieldMap: Map<string, FieldType>
  updatableFields: string[]
}

export function adaptFormMeta(meta: FormMeta): AdaptedFormMeta {
  const fieldMap = new Map<string, FieldType>()
  const updatableFields: string[] = []

  const tabs = meta.tabs.map((tab) => {
    const fields = tab.fields.map((field) => {
      const adaptedField: FieldType = {
        ...field,
        hidden: field.hidden === true,
        readonly: field.readonly === true,
        update: field.update === true,
        inlineWithPrevious: field.inlineWithPrevious === true,
      }
      if (field.name) {
        fieldMap.set(field.name.toLowerCase(), adaptedField)
        if (adaptedField.update && field.name !== meta.idField) {
          updatableFields.push(field.name)
        }
      }
      return adaptedField
    })
    return { ...tab, fields }
  })

  return {
    ...meta,
    tabs,
    fieldMap,
    updatableFields,
  }
}
