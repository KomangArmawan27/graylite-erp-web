export type AdaptedRow = Record<string, unknown> & { __key: unknown }

export function adaptRows(items: Array<Record<string, unknown>>, rowKey: string): AdaptedRow[] {
  return items.map((row) => ({
    ...row,
    __key: row[rowKey],
  }))
}
