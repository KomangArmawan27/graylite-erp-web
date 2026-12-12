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

export function getIconForKey(iconKey: string | null, type: 'folder' | 'screen'): LucideIcon {
  if (!iconKey) {
    return type === 'folder' ? Folder : FileText
  }

  // Remove trailing digits and lowercase
  const cleanKey = iconKey.replace(/\d+$/, '').toLowerCase()

  switch (cleanKey) {
    case 'sales':
      return ShoppingCart
    case 'accounting':
      return Calculator
    case 'purchasing':
      return ShoppingBag
    case 'inventory':
      return Boxes
    case 'people':
      return Users
    case 'schedule':
      return CalendarDays
    case 'bill':
      return Receipt
    case 'report':
      return BarChart3
    case 'implementator':
      return Wrench
    default:
      return type === 'folder' ? Folder : FileText
  }
}
