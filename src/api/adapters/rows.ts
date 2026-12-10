export function adaptRows(items: Array<Record<string, any>>, rowKey: string) {
  return items.map((row) => ({
    ...row,
    __key: row[rowKey],
  }))
}
