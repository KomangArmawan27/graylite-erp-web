import { useQuery } from '@tanstack/vue-query'
import { getMenuTree } from '../../api/endpoints/menuTree'
import { fromTree } from './adapters'

export function useSidebarMenu(showUnsupported: boolean = false) {
  const query = useQuery({
    queryKey: ['menu', 'tree'],
    queryFn: async () => {
      const res = await getMenuTree()
      return fromTree(res, showUnsupported)
    },
    staleTime: 5 * 60 * 1000,
  })

  return query
}
