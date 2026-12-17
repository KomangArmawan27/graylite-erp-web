<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useQuery, useInfiniteQuery } from '@tanstack/vue-query'
import { getPickerMeta, getPickerRows } from '../../api/endpoints/picker'
import { toDisplay, type Cell } from '../../api/adapters/value'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import Button from '../../components/ui/Button.vue'
import { Search, X } from '@lucide/vue'

const props = defineProps<{
  isOpen: boolean
  pickerHdrId: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', row: Record<string, unknown>): void
}>()

const searchInput = ref('')
const debouncedSearch = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim()
  }, 300)
})

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      searchInput.value = ''
      debouncedSearch.value = ''
    }
  }
)

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const metaQuery = useQuery({
  queryKey: computed(() => ['meta', 'picker', props.pickerHdrId]),
  enabled: computed(() => props.isOpen && props.pickerHdrId > 0),
  queryFn: () => getPickerMeta(props.pickerHdrId),
  staleTime: 5 * 60 * 1000,
})

const rowsQuery = useInfiniteQuery({
  queryKey: computed(() => ['picker', props.pickerHdrId, debouncedSearch.value]),
  enabled: computed(() => props.isOpen && props.pickerHdrId > 0),
  initialPageParam: null as string | null,
  queryFn: ({ pageParam }) =>
    getPickerRows(props.pickerHdrId, {
      q: debouncedSearch.value || undefined,
      cursor: pageParam,
      pageSize: 50,
    }),
  getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
  staleTime: 30 * 1000,
})

const meta = computed(() => metaQuery.data.value ?? null)

const visibleDisplayColumns = computed(() =>
  (meta.value?.columns ?? []).filter(
    (c) => c.hidden !== true && !c.name.toLowerCase().endsWith('_id')
  )
)

const titleCol = computed(() => {
  const cols = visibleDisplayColumns.value
  return (
    cols.find((c) => c.name.endsWith('_no') || c.name.endsWith('_code')) ??
    cols[0] ??
    null
  )
})

const subtitleCol = computed(() => {
  const cols = visibleDisplayColumns.value
  return (
    cols.find(
      (c) =>
        c.name !== titleCol.value?.name &&
        (c.name.endsWith('_desc') || c.name.endsWith('_name'))
    ) ??
    cols.find((c) => c.name !== titleCol.value?.name) ??
    null
  )
})

const extraCols = computed(() =>
  visibleDisplayColumns.value.filter(
    (c) => c.name !== titleCol.value?.name && c.name !== subtitleCol.value?.name
  )
)

const rows = computed<Array<Record<string, unknown>>>(() =>
  rowsQuery.data.value?.pages.flatMap((p) => p.items) ?? []
)

function formatCol(row: Record<string, unknown>, col: { name: string; type?: string; scale?: number } | null): string {
  if (!col) return ''
  const raw = row[col.name] as Cell
  return toDisplay(raw, col.type ?? 'text', col.scale ?? (col.type === 'money' || col.type === 'number' ? 2 : 0))
}

function selectRow(row: Record<string, unknown>) {
  emit('select', row)
  emit('close')
}
</script>

<template>
  <BottomSheet :isOpen="isOpen" :title="meta?.caption || 'Select Item'" @close="$emit('close')">
    <div class="space-y-4">
      <div class="relative">
        <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          v-model="searchInput"
          type="search"
          placeholder="Search..."
          aria-label="Search picker"
          class="w-full pl-10 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
        />
        <button
          v-if="searchInput"
          type="button"
          @click="searchInput = ''; debouncedSearch = ''"
          aria-label="Clear search"
          class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div v-if="metaQuery.isLoading.value || rowsQuery.isLoading.value" class="space-y-2">
        <Skeleton className="h-12 w-full rounded-lg" v-for="i in 4" :key="i" />
      </div>

      <ErrorState
        v-else-if="metaQuery.error.value || rowsQuery.error.value"
        :error="(metaQuery.error.value || rowsQuery.error.value)!"
        :onRetry="() => { metaQuery.refetch(); rowsQuery.refetch() }"
      />

      <div v-else-if="rows.length === 0" class="text-center py-8 text-sm text-gray-500">
        No items found.
      </div>

      <div v-else class="divide-y divide-gray-100 dark:divide-gray-800 max-h-[60vh] overflow-y-auto">
        <button
          v-for="(row, idx) in rows"
          :key="String(meta?.rowKey ? row[meta.rowKey] ?? idx : idx)"
          type="button"
          @click="selectRow(row)"
          class="w-full text-left py-3 px-2 hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-lg cursor-pointer transition-colors min-h-[44px]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
              {{ formatCol(row, titleCol) }}
            </div>
            <div
              v-if="extraCols.length > 0"
              class="text-xs text-gray-500 dark:text-gray-400 tabular-nums flex-shrink-0"
            >
              {{ extraCols.map((c) => formatCol(row, c)).filter(Boolean).join(' · ') }}
            </div>
          </div>
          <div v-if="subtitleCol" class="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
            {{ formatCol(row, subtitleCol) }}
          </div>
        </button>

        <div v-if="rowsQuery.hasNextPage.value" class="pt-3 flex justify-center">
          <Button
            size="sm"
            variant="secondary"
            :loading="rowsQuery.isFetchingNextPage.value"
            @click="rowsQuery.fetchNextPage()"
          >
            Load more
          </Button>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>
