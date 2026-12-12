import { htmlToText } from '../../lib/html'
import type { MenuTreeResponse, MenuNode } from '../../api/schemas/menuTree'
import type { MenuResponse } from '../../api/schemas/menu'

export interface SidebarNode {
  key: string
  kind: 'folder' | 'screen' | 'separator'
  label: string
  subtitle: string | null
  iconKey: string | null
  shortcut: string | null
  depth: number
  to: string | null
  disabled: boolean
  disabledReason: string | null
  hdrId: number | null
  children: SidebarNode[]
  ancestors: string[]
  searchText: string
}

export function fromTree(response: MenuTreeResponse, showUnsupported: boolean = false): SidebarNode[] {
  let nodeCounter = 0

  function convertNode(node: MenuNode, depth: number, ancestors: string[]): SidebarNode | null {
    if (depth > 6) return null
    nodeCounter++
    if (nodeCounter > 2000) return null

    const key = `n-${node.id ?? nodeCounter}`
    const label = htmlToText(node.caption || '')
    const iconKey = node.iconKey ?? null
    const shortcut = node.shortcut ?? null

    if (node.type === 'folder') {
      const children: SidebarNode[] = []
      for (const child of node.children || []) {
        const converted = convertNode(child, depth + 1, [...ancestors, key])
        if (converted) children.push(converted)
      }

      if (!showUnsupported && children.length === 0) {
        return null
      }

      const searchText = `${label} ${node.title || ''} ${shortcut || ''}`.toLowerCase()
      return {
        key,
        kind: 'folder',
        label,
        subtitle: node.title ? htmlToText(node.title) : null,
        iconKey,
        shortcut,
        depth,
        to: null,
        disabled: false,
        disabledReason: null,
        hdrId: null,
        children,
        ancestors,
        searchText,
      }
    }

    if (node.type === 'screen') {
      const isSupported = node.supported && node.screenType === 'browser' && node.hdrId != null
      const disabled = !isSupported

      if (!showUnsupported && disabled) {
        return null
      }

      const disabledReason = disabled
        ? node.reason === 'unsupported_type'
          ? 'Not available in the web app yet'
          : 'This screen is not configured'
        : null

      const to = isSupported ? `/b/${node.hdrId}` : null
      const searchText = `${label} ${node.title || ''} ${shortcut || ''} ${node.command || ''}`.toLowerCase()

      return {
        key,
        kind: 'screen',
        label,
        subtitle: node.title && node.title !== label ? htmlToText(node.title) : null,
        iconKey,
        shortcut,
        depth,
        to,
        disabled,
        disabledReason,
        hdrId: node.hdrId ?? null,
        children: [],
        ancestors,
        searchText,
      }
    }

    if (node.type === 'separator') {
      return {
        key,
        kind: 'separator',
        label,
        subtitle: null,
        iconKey: null,
        shortcut: null,
        depth,
        to: null,
        disabled: false,
        disabledReason: null,
        hdrId: null,
        children: [],
        ancestors,
        searchText: '',
      }
    }

    return null
  }

  const result: SidebarNode[] = []
  for (const item of response.items || []) {
    const converted = convertNode(item, 0, [])
    if (converted) result.push(converted)
  }

  // Prune consecutive, first, or last separators
  return pruneSeparators(result)
}

function pruneSeparators(nodes: SidebarNode[]): SidebarNode[] {
  const filtered = nodes.filter((node, idx, arr) => {
    if (node.kind !== 'separator') return true
    if (idx === 0 || idx === arr.length - 1) return false
    if (arr[idx - 1]?.kind === 'separator') return false
    return true
  })

  return filtered.map((node) => ({
    ...node,
    children: pruneSeparators(node.children),
  }))
}

export function fromFlat(response: MenuResponse): SidebarNode[] {
  const moduleMap = new Map<string, MenuResponse['items']>()

  for (const item of response.items || []) {
    const mod = item.module || 'General'
    if (!moduleMap.has(mod)) {
      moduleMap.set(mod, [])
    }
    moduleMap.get(mod)!.push(item)
  }

  const nodes: SidebarNode[] = []
  let modIdx = 0

  for (const [moduleName, items] of moduleMap.entries()) {
    modIdx++
    const modKey = `m-${modIdx}`
    const groupMap = new Map<string, MenuResponse['items']>()
    const nullGroupItems: MenuResponse['items'] = []

    for (const item of items) {
      if (item.group) {
        if (!groupMap.has(item.group)) {
          groupMap.set(item.group, [])
        }
        groupMap.get(item.group)!.push(item)
      } else {
        nullGroupItems.push(item)
      }
    }

    const children: SidebarNode[] = []

    for (const item of nullGroupItems) {
      const screenKey = `s-${item.hdrId}`
      const label = htmlToText(item.caption)
      children.push({
        key: screenKey,
        kind: 'screen',
        label,
        subtitle: null,
        iconKey: null,
        shortcut: null,
        depth: 1,
        to: `/b/${item.hdrId}`,
        disabled: false,
        disabledReason: null,
        hdrId: item.hdrId,
        children: [],
        ancestors: [modKey],
        searchText: `${label} ${item.code}`.toLowerCase(),
      })
    }

    let gIdx = 0
    for (const [groupName, groupItems] of groupMap.entries()) {
      gIdx++
      const groupKey = `g-${modIdx}-${gIdx}`
      const groupChildren: SidebarNode[] = []

      for (const item of groupItems) {
        const screenKey = `s-${item.hdrId}`
        const label = htmlToText(item.caption)
        groupChildren.push({
          key: screenKey,
          kind: 'screen',
          label,
          subtitle: groupName,
          iconKey: null,
          shortcut: null,
          depth: 2,
          to: `/b/${item.hdrId}`,
          disabled: false,
          disabledReason: null,
          hdrId: item.hdrId,
          children: [],
          ancestors: [modKey, groupKey],
          searchText: `${label} ${groupName} ${item.code}`.toLowerCase(),
        })
      }

      children.push({
        key: groupKey,
        kind: 'folder',
        label: groupName,
        subtitle: null,
        iconKey: null,
        shortcut: null,
        depth: 1,
        to: null,
        disabled: false,
        disabledReason: null,
        hdrId: null,
        children: groupChildren,
        ancestors: [modKey],
        searchText: groupName.toLowerCase(),
      })
    }

    nodes.push({
      key: modKey,
      kind: 'folder',
      label: moduleName,
      subtitle: null,
      iconKey: null,
      shortcut: null,
      depth: 0,
      to: null,
      disabled: false,
      disabledReason: null,
      hdrId: null,
      children,
      ancestors: [],
      searchText: moduleName.toLowerCase(),
    })
  }

  return nodes
}
