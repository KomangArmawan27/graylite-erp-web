import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ZodError } from 'zod'
import { getMenuTree } from '../../api/endpoints/menuTree'
import { getMenu } from '../../api/endpoints/menu'
import { ApiError } from '../../api/errors'
import { features } from '../../config/features'
import { useAuthStore } from '../../stores/auth'
import { fromTree, fromFlat, type SidebarNode } from './adapters'
import type { MenuTreeResponse } from '../../api/schemas/menuTree'
import type { MenuResponse } from '../../api/schemas/menu'

type RawMenuPayload =
  | { source: 'tree'; tree: MenuTreeResponse }
  | { source: 'flat'; flat: MenuResponse }

const sessionTreeFallback = ref(false)
let loggedFallbackOnce = false

export function resetMenuFallback() {
  sessionTreeFallback.value = false
  loggedFallbackOnce = false
}

function shouldFallbackFromTreeError(err: unknown): boolean {
  if (err instanceof ZodError) return true
  if (err instanceof ApiError) {
    return (
      err.status === 404 ||
      err.status === 405 ||
      err.code === 'not_found' ||
      err.code === 'config_error' ||
      err.code === 'not_implemented'
    )
  }
  if (err instanceof Error && err.message.startsWith('Invalid menu node')) {
    return true
  }
  return false
}

export function useSidebarMenu(
  showUnsupported: MaybeRefOrGetter<boolean> = false,
  options?: { useTree?: boolean }
) {
  const authStore = useAuthStore()
  const queryClient = useQueryClient()
  const useTreeConfigured = options?.useTree ?? features.menuTree

  const mode = computed<'tree' | 'flat'>(() =>
    useTreeConfigured && !sessionTreeFallback.value ? 'tree' : 'flat'
  )

  const userId = computed(() => authStore.user?.id ?? 'anon')

  const query = useQuery<RawMenuPayload>({
    queryKey: computed(() => ['menu', mode.value, userId.value]),
    queryFn: async () => {
      if (mode.value === 'tree') {
        try {
          const tree = await getMenuTree()
          return { source: 'tree', tree }
        } catch (err) {
          if (shouldFallbackFromTreeError(err)) {
            if (import.meta.env.DEV && !loggedFallbackOnce) {
              loggedFallbackOnce = true
              console.warn('GET /v1/menu/tree unavailable or invalid, falling back to flat /v1/menu for this session.')
            }
            const flat = await getMenu()
            const payload: RawMenuPayload = { source: 'flat', flat }
            queryClient.setQueryData(['menu', 'flat', userId.value], payload)
            sessionTreeFallback.value = true
            return payload
          }
          throw err
        }
      }

      const flat = await getMenu()
      return { source: 'flat', flat }
    },
    staleTime: 5 * 60 * 1000,
  })

  const nodes = computed<SidebarNode[]>(() => {
    const raw = query.data.value
    if (!raw) return []
    const includeUnsupported = toValue(showUnsupported)
    return raw.source === 'tree'
      ? fromTree(raw.tree, includeUnsupported)
      : fromFlat(raw.flat, includeUnsupported)
  })

  return {
    ...query,
    data: nodes,
    source: computed(() => query.data.value?.source ?? mode.value),
  }
}
