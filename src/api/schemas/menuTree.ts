import { z } from 'zod'

export interface FolderNodeRaw {
  id: number
  type: 'folder'
  caption: string
  title?: string | null
  iconKey?: string | null
  shortcut?: string | null
  children: MenuNode[]
}

export interface ScreenNodeRaw {
  id: number
  type: 'screen'
  caption: string
  title?: string | null
  iconKey?: string | null
  shortcut?: string | null
  command?: string
  hdrId?: number | null
  screenType?: string | null
  detailHdrId?: number | null
  supported: boolean
  reason?: string | null
}

export interface SeparatorNodeRaw {
  id: number
  type: 'separator'
  caption?: string
}

export type MenuNode = FolderNodeRaw | ScreenNodeRaw | SeparatorNodeRaw

const FolderSchema: z.ZodType<FolderNodeRaw> = z.lazy(() =>
  z
    .object({
      id: z.number(),
      type: z.literal('folder'),
      caption: z.string(),
      title: z.string().nullable().optional(),
      iconKey: z.string().nullable().optional(),
      shortcut: z.string().nullable().optional(),
      children: z.array(z.unknown()).transform((arr) => parseMenuNodes(arr)),
    })
    .passthrough()
)

const ScreenSchema = z
  .object({
    id: z.number(),
    type: z.literal('screen'),
    caption: z.string(),
    title: z.string().nullable().optional(),
    iconKey: z.string().nullable().optional(),
    shortcut: z.string().nullable().optional(),
    command: z.string().optional(),
    hdrId: z.number().nullable().optional(),
    screenType: z.string().nullable().optional(),
    detailHdrId: z.number().nullable().optional(),
    supported: z.boolean(),
    reason: z.string().nullable().optional(),
  })
  .passthrough()

const SeparatorSchema = z
  .object({
    id: z.number(),
    type: z.literal('separator'),
    caption: z.string().optional(),
  })
  .passthrough()

export const MenuNodeSchema: z.ZodType<MenuNode> = z.lazy(() =>
  z.union([FolderSchema, ScreenSchema, SeparatorSchema])
)

function parseMenuNodes(rawItems: unknown[]): MenuNode[] {
  const result: MenuNode[] = []
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue
    const nodeType = (item as { type?: unknown }).type
    if (nodeType === 'folder') {
      result.push(FolderSchema.parse(item))
    } else if (nodeType === 'screen') {
      result.push(ScreenSchema.parse(item))
    } else if (nodeType === 'separator') {
      result.push(SeparatorSchema.parse(item))
    } else if (typeof nodeType === 'string') {
      if (import.meta.env.DEV) {
        console.warn(`Dropping unknown menu node type: "${nodeType}"`)
      }
    } else {
      // Invalid node without a string type -> fail loudly so caller can fallback
      throw new Error('Invalid menu node: missing string type')
    }
  }
  return result
}

export const MenuTreeResponseSchema = z
  .object({
    source: z.string(),
    count: z.number(),
    items: z.array(z.unknown()).transform((arr) => parseMenuNodes(arr)),
  })
  .passthrough()

export type MenuTreeResponse = z.infer<typeof MenuTreeResponseSchema>
