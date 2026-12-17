import {
  ShoppingCart,
  Calculator,
  ShoppingBag,
  Boxes,
  Users,
  CalendarDays,
  Receipt,
  BarChart3,
  Wrench,
  Folder,
  FileText,
  type LucideIcon,
} from '@lucide/vue'

const ICON_PREFIX_MAP: Array<[string, LucideIcon]> = [
  ['sales', ShoppingCart],
  ['accounting', Calculator],
  ['purchasing', ShoppingBag],
  ['inventory', Boxes],
  ['people', Users],
  ['schedule', CalendarDays],
  ['bill', Receipt],
  ['report', BarChart3],
  ['implementator', Wrench],
]

export function getIconForKey(iconKey: string | null, type: 'folder' | 'screen'): LucideIcon {
  if (!iconKey || typeof iconKey !== 'string') {
    return type === 'folder' ? Folder : FileText
  }

  // Strip trailing digits and lowercase; never treat iconKey as a URL or file path
  const cleanKey = iconKey.trim().replace(/\d+$/, '').toLowerCase()
  if (!cleanKey || cleanKey.includes('/') || cleanKey.includes('\\') || cleanKey.includes('.')) {
    return type === 'folder' ? Folder : FileText
  }

  for (const [prefix, icon] of ICON_PREFIX_MAP) {
    if (cleanKey === prefix || cleanKey.startsWith(prefix)) {
      return icon
    }
  }

  return type === 'folder' ? Folder : FileText
}
