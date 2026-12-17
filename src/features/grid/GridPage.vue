<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { getGridMeta, getGridRows } from '../../api/endpoints/grid'
import type { AdaptedColumn } from '../../api/adapters/browser'
import { toDisplay, type Cell } from '../../api/adapters/value'
import { parseFlowState } from '../../lib/html'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import Badge from '../../components/ui/Badge.vue'
import { RefreshCw } from '@lucide/vue'

const route = useRoute()

const hdrId = computed(() => Number(route.params.hdrId))
const parentId = computed(() => {
  const raw = route.query.parentId
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
})

const metaQuery = useQuery({
  queryKey: computed(() => ['meta', 'grid', hdrId.value]),
  queryFn: () => getGridMeta(hdrId.value),
  staleTime: 5 * 60 * 1000,
})

const rowsQuery = useQuery({
  queryKey: computed(() => ['grid-rows', hdrId.value, parentId.value]),
  enabled: computed(() => Boolean(metaQuery.data.value)),
  queryFn: () => getGridRows(hdrId.value, parentId.value),
  staleTime: 0,
})

const meta = computed(() => metaQuery.data.value ?? null)
const rows = computed(() => rowsQuery.data.value?.items ?? [])
const visibleColumns = computed(() => meta.value?.visibleColumns ?? [])

function isNumericCol(col: AdaptedColumn): boolean {
  return col.type === 'money' || col.type === 'number' || col.type === 'integer'
}

function isHtmlBadgeCell(row: Record<string, unknown>, col: AdaptedColumn): boolean {
  const val = row[col.name]
  return (typeof val === 'string' && val.includes('<')) || /flow|state|status/i.test(col.name)
}

function formatCell(row: Record<string, unknown>, col: AdaptedColumn): string {
  const raw = row[col.name] as Cell
  return toDisplay(
    raw,
    col.type,
    col.scale ?? (col.type === 'money' || col.type === 'number' ? 2 : 0)
  )
}

function clampedWidth(col: AdaptedColumn): string | undefined {
  if (!col.width) return undefined
  const px = Math.min(360, Math.max(60, col.width))
  return `${px}px`
}

function rowKeyVal(row: Record<string, unknown>, idx: number): string {
  const rk = meta.value?.rowKey
  if (rk && row[rk] !== undefined && row[rk] !== null && row[rk] !== '') {
    return String(row[rk])
  }
  return String(idx)
}
</script>

<template>
  <div class="max-w-6xl mx-auto p-4 sm:p-6 space-y-4 pb-16">
    <!-- Header -->
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100 truncate">
          {{ meta?.caption || 'Grid Viewer' }}
        </h2>
        <p class="text-xs text-gray-500 mt-0.5">
          Grid #{{ hdrId }}<span v-if="parentId"> · Parent #{{ parentId }}</span> · Read-only
        </p>
      </div>

      <button
        type="button"
        @click="rowsQuery.refetch()"
        :disabled="rowsQuery.isFetching.value"
        class="p-2 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-50"
        aria-label="Refresh grid"
        title="Refresh"
      >
        <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': rowsQuery.isFetching.value }" />
      </button>
    </div>

    <!-- Loading -->
    <div v-if="metaQuery.isLoading.value || rowsQuery.isLoading.value" class="space-y-3">
      <Skeleton className="h-14 w-full rounded-xl" v-for="i in 4" :key="i" />
    </div>

    <!-- Error -->
    <ErrorState
      v-else-if="metaQuery.error.value || rowsQuery.error.value"
      :error="(metaQuery.error.value || rowsQuery.error.value)!"
      :onRetry="() => { metaQuery.refetch(); rowsQuery.refetch() }"
    />

    <!-- Empty -->
    <EmptyState
      v-else-if="rows.length === 0"
      title="No rows found"
      message="This grid currently has no data to display."
    />

    <!-- Data -->
    <template v-else-if="meta">
      <!-- Desktop Table -->
      <div class="hidden md:block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
        <div class="overflow-x-auto max-h-[75vh]">
          <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-800 text-sm">
            <thead class="bg-gray-50 dark:bg-gray-800/80 sticky top-0 z-10">
              <tr>
                <th class="px-3 py-3 text-left text-xs font-semibold text-gray-500 w-12">No</th>
                <th
                  v-for="col in visibleColumns"
                  :key="col.name"
                  scope="col"
                  :style="{ minWidth: clampedWidth(col) }"
                  class="px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider"
                  :class="isNumericCol(col) ? 'text-right' : 'text-left'"
                >
                  {{ col.caption || col.name }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
              <tr
                v-for="(row, idx) in rows"
                :key="rowKeyVal(row, idx)"
                class="hover:bg-gray-50 dark:hover:bg-gray-800/40"
              >
                <td class="px-3 py-3 text-xs text-gray-500 tabular-nums">{{ idx + 1 }}</td>
                <td
                  v-for="col in visibleColumns"
                  :key="col.name"
                  class="px-4 py-3 whitespace-nowrap text-gray-900 dark:text-gray-100"
                  :class="isNumericCol(col) ? 'text-right tabular-nums font-medium' : 'text-left'"
                >
                  <template v-if="isHtmlBadgeCell(row, col) && row[col.name]">
                    <Badge
                      :text="parseFlowState(String(row[col.name])).text"
                      :color="parseFlowState(String(row[col.name])).color"
                    />
                  </template>
                  <template v-else>
                    {{ formatCell(row, col) }}
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mobile Cards -->
      <div class="md:hidden space-y-3">
        <article
          v-for="(row, idx) in rows"
          :key="rowKeyVal(row, idx)"
          class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2"
        >
          <div class="text-xs font-mono text-gray-400">#{{ idx + 1 }}</div>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <template v-for="col in visibleColumns" :key="col.name">
              <dt class="text-gray-500 dark:text-gray-400 truncate">{{ col.caption || col.name }}</dt>
              <dd
                class="text-gray-900 dark:text-gray-100 text-right truncate"
                :class="isNumericCol(col) ? 'tabular-nums font-medium' : ''"
              >
                <Badge
                  v-if="isHtmlBadgeCell(row, col) && row[col.name]"
                  :text="parseFlowState(String(row[col.name])).text"
                  :color="parseFlowState(String(row[col.name])).color"
                />
                <span v-else>{{ formatCell(row, col) || '—' }}</span>
              </dd>
            </template>
          </dl>
        </article>
      </div>
    </template>
  </div>
</template>
