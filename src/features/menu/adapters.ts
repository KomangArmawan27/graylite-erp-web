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

function pruneSeparators(nodes: SidebarNode[]): SidebarNode[] {
  const result: SidebarNode[] = []
  for (const node of nodes) {
    const cleaned =
      node.kind === 'folder'
        ? { ...node, children: pruneSeparators(node.children) }
        : node

    if (cleaned.kind === 'separator') {
      // Drop leading or consecutive separators
      if (result.length === 0 || result[result.length - 1]?.kind === 'separator') {
        continue
      }
    }
    result.push(cleaned)
  }

  // Drop trailing separator
  while (result.length > 0 && result[result.length - 1]?.kind === 'separator') {
    result.pop()
  }

  return result
}

function hasAnyScreen(nodes: SidebarNode[]): boolean {
  for (const n of nodes) {
    if (n.kind === 'screen') return true
    if (n.kind === 'folder' && hasAnyScreen(n.children)) return true
  }
  return false
}

export function fromTree(response: MenuTreeResponse, showUnsupported: boolean = false): SidebarNode[] {
  let nodeCounter = 0

  function convertNode(
    node: MenuNode,
    depth: number,
    ancestors: string[],
    visitedIds: Set<number>
  ): SidebarNode | null {
    if (depth > 6) return null
    nodeCounter++
    if (nodeCounter > 2000) return null

    if (typeof node.id === 'number' && visitedIds.has(node.id)) {
      return null
    }

    const key = `n-${node.id ?? nodeCounter}`
    const label = htmlToText(node.caption || '')

    if (node.type === 'folder') {
      const nextVisited = new Set(visitedIds)
      if (typeof node.id === 'number') nextVisited.add(node.id)

      const iconKey = node.iconKey ?? null
      const shortcut = node.shortcut ?? null
      const children: SidebarNode[] = []

      for (const child of node.children || []) {
        const converted = convertNode(child, depth + 1, [...ancestors, key], nextVisited)
        if (converted) children.push(converted)
      }

      const prunedChildren = pruneSeparators(children)
      if (!hasAnyScreen(prunedChildren)) {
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
        children: prunedChildren,
        ancestors,
        searchText,
      }
    }

    if (node.type === 'screen') {
      const iconKey = node.iconKey ?? null
      const shortcut = node.shortcut ?? null
      const isSupportedBrowser = node.supported && node.screenType === 'browser' && node.hdrId != null
      const isSupportedGrid = node.supported && node.screenType === 'grid' && node.hdrId != null
      const isSupported = isSupportedBrowser || isSupportedGrid
      const disabled = !isSupported

      if (!showUnsupported && disabled) {
        return null
      }

      const disabledReason = disabled
        ? node.reason === 'unsupported_type'
          ? 'Not available in the web app yet'
          : 'This screen is not configured'
        : null

      const to = isSupportedBrowser
        ? `/b/${node.hdrId}`
        : isSupportedGrid
          ? `/g/${node.hdrId}`
          : null
      const titleText = node.title ? htmlToText(node.title) : null
      const subtitle = titleText && titleText !== label ? titleText : null
      const searchText = `${label} ${titleText || ''} ${shortcut || ''} ${node.command || ''}`.toLowerCase()

      return {
        key,
        kind: 'screen',
        label,
        subtitle,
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
    const converted = convertNode(item, 0, [], new Set())
    if (converted) result.push(converted)
  }

  return pruneSeparators(result)
}

export function fromFlat(response: MenuResponse, showUnsupported: boolean = false): SidebarNode[] {
  const moduleMap = new Map<string, MenuResponse['items']>()

  for (const item of response.items || []) {
    const mod = item.module || 'General'
    if (!moduleMap.has(mod)) {
      moduleMap.set(mod, [])
    }
    moduleMap.get(mod)!.push(item)
  }

  const nodes: SidebarNode[] = []

  for (const [moduleName, items] of moduleMap.entries()) {
    const modKey = `m-${moduleName}`
    const groupMap = new Map<string, MenuResponse['items']>()
    const nullGroupItems: MenuResponse['items'] = []

    // Detect repeated captions across groups inside the module
    const captionCounts = new Map<string, number>()
    for (const item of items) {
      const cap = htmlToText(item.caption)
      captionCounts.set(cap, (captionCounts.get(cap) ?? 0) + 1)
    }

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

    const toScreenNode = (
      item: MenuResponse['items'][number],
      depth: number,
      ancestors: string[],
      groupName: string | null
    ): SidebarNode | null => {
      const isSupported = item.type === 'browser' && item.hdrId != null
      const disabled = !isSupported
      if (!showUnsupported && disabled) return null

      const label = htmlToText(item.caption)
      const subtitle =
        groupName && (captionCounts.get(label) ?? 0) > 1 ? groupName : null

      return {
        key: `s-${item.hdrId}`,
        kind: 'screen',
        label,
        subtitle,
        iconKey: null,
        shortcut: null,
        depth,
        to: isSupported ? `/b/${item.hdrId}` : null,
        disabled,
        disabledReason: disabled ? 'Not available in the web app yet' : null,
        hdrId: item.hdrId,
        children: [],
        ancestors,
        searchText: `${label} ${moduleName} ${groupName || ''} ${item.code}`.toLowerCase(),
      }
    }

    for (const item of nullGroupItems) {
      const s = toScreenNode(item, 1, [modKey], null)
      if (s) children.push(s)
    }

    for (const [groupName, groupItems] of groupMap.entries()) {
      const groupKey = `g-${moduleName}-${groupName}`
      const groupChildren: SidebarNode[] = []

      for (const item of groupItems) {
        const s = toScreenNode(item, 2, [modKey, groupKey], groupName)
        if (s) groupChildren.push(s)
      }

      if (groupChildren.length > 0) {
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
          searchText: `${groupName} ${moduleName}`.toLowerCase(),
        })
      }
    }

    if (children.length > 0) {
      nodes.push({
        key: modKey,
        kind: 'folder',
        label: moduleName,
        subtitle: null,
        iconKey: moduleName.toLowerCase(),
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
  }

  return nodes
}

export function filterSidebarTree(nodes: SidebarNode[], rawQuery: string): SidebarNode[] {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return nodes

  function filterNode(node: SidebarNode): SidebarNode | null {
    if (node.kind === 'separator') return null

    const selfMatches = node.searchText.includes(q)
    const filteredChildren = node.children
      .map(filterNode)
      .filter((c): c is SidebarNode => c !== null)

    if (node.kind === 'folder') {
      if (filteredChildren.length > 0) {
        return { ...node, children: filteredChildren }
      }
      if (selfMatches && node.children.length > 0) {
        return { ...node, children: node.children.filter((c) => c.kind !== 'separator') }
      }
      return null
    }

    return selfMatches ? node : null
  }

  return nodes.map(filterNode).filter((n): n is SidebarNode => n !== null)
}

export function findBestSearchMatch(nodes: SidebarNode[], rawQuery: string): SidebarNode | null {
  const q = rawQuery.trim().toLowerCase()
  if (!q) return null

  const supportedScreens: SidebarNode[] = []
  function collect(list: SidebarNode[]) {
    for (const n of list) {
      if (n.kind === 'screen' && !n.disabled && n.to) {
        supportedScreens.push(n)
      }
      if (n.children.length > 0) {
        collect(n.children)
      }
    }
  }
  collect(nodes)

  const exactShortcut = supportedScreens.find(
    (s) => s.shortcut && s.shortcut.trim().toLowerCase() === q
  )
  if (exactShortcut) return exactShortcut

  return supportedScreens[0] ?? null
}

export function collectTreeKeys(nodes: SidebarNode[]): {
  folderKeys: Set<string>
  screensByHdrId: Map<number, SidebarNode>
} {
  const folderKeys = new Set<string>()
  const screensByHdrId = new Map<number, SidebarNode>()

  function walk(list: SidebarNode[]) {
    for (const n of list) {
      if (n.kind === 'folder') {
        folderKeys.add(n.key)
        walk(n.children)
      } else if (n.kind === 'screen' && n.hdrId != null) {
        screensByHdrId.set(n.hdrId, n)
      }
    }
  }

  walk(nodes)
  return { folderKeys, screensByHdrId }
}
