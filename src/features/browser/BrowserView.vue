<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useInfiniteQuery, useQueryClient } from '@tanstack/vue-query'
import { getBrowserMeta, getBrowserRows } from '../../api/endpoints/browser'
import { deleteBrowserRow } from '../../api/endpoints/delete'
import { adaptBrowserMeta, type AdaptedColumn } from '../../api/adapters/browser'
import { adaptRows, type AdaptedRow } from '../../api/adapters/rows'
import { toDisplay, type Cell } from '../../api/adapters/value'
import { ApiError } from '../../api/errors'
import { deleteDraft } from '../../lib/drafts'
import { parseFlowState } from '../../lib/html'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/Button.vue'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Dialog from '../../components/ui/Dialog.vue'
import CommandBar from '../commands/CommandBar.vue'
import {
  Plus,
  Search,
  ChevronDown,
  ChevronUp,
  Filter,
  Calendar,
  RefreshCw,
  LayoutGrid,
  Table as TableIcon,
  ArrowUpDown,
  Trash2,
  X,
} from '@lucide/vue'

const SORTABLE_TYPES = new Set(['text', 'date', 'integer', 'number', 'money'])

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const authStore = useAuthStore()
const uiStore = useUiStore()

const pendingDeleteRow = ref<AdaptedRow | null>(null)
const deletingRow = ref(false)

const hdrId = computed(() => Number(route.params.hdrId))
const userId = computed(() => String(authStore.user?.id ?? 'anon'))

const draftFilters = ref<Record<string, string>>({})
const appliedFilters = ref<Record<string, string>>({})
const filtersInitializedForHdr = ref<number | null>(null)
const isFilterSheetOpen = ref(false)

const searchInput = ref('')
const debouncedSearch = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

const sortParam = ref('')
const viewMode = ref<'cards' | 'table'>('table')
const expandedRows = ref<Record<string, boolean>>({})
const loadMoreSentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function storageKey(suffix: string): string {
  return `browser.${userId.value}.${hdrId.value}.${suffix}`
}

function loadPersistedUiPrefs() {
  if (typeof localStorage === 'undefined') return
  const savedView = localStorage.getItem(storageKey('viewMode'))
  viewMode.value = savedView === 'cards' ? 'cards' : 'table'
  sortParam.value = localStorage.getItem(storageKey('sort')) ?? ''
}

function saveViewMode(mode: 'cards' | 'table') {
  viewMode.value = mode
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(storageKey('viewMode'), mode)
  }
}

function saveSort(val: string) {
  sortParam.value = val
  if (typeof localStorage !== 'undefined') {
    if (val) {
      localStorage.setItem(storageKey('sort'), val)
    } else {
      localStorage.removeItem(storageKey('sort'))
    }
  }
}

// 1. Fetch & adapt browser meta
const metaQuery = useQuery({
  queryKey: computed(() => ['meta', 'browser', hdrId.value]),
  queryFn: async () => adaptBrowserMeta(await getBrowserMeta(hdrId.value)),
  staleTime: 5 * 60 * 1000,
})

const meta = computed(() => metaQuery.data.value ?? null)

function initializeFiltersFromMeta() {
  const m = meta.value
  if (!m) return

  const defaults: Record<string, string> = {}
  for (const f of m.filters) {
    defaults[f.name] = f.default ?? ''
  }

  // Merge user-saved overrides for this specific hdrId
  if (typeof localStorage !== 'undefined') {
    const savedRaw = localStorage.getItem(storageKey('filters'))
    if (savedRaw) {
      try {
        const saved = JSON.parse(savedRaw) as Record<string, string>
        for (const f of m.filters) {
          if (!f.hidden && typeof saved[f.name] === 'string') {
            defaults[f.name] = saved[f.name]!
          }
        }
      } catch {
        // ignore corrupt storage
      }
    }
  }

  draftFilters.value = { ...defaults }
  appliedFilters.value = { ...defaults }
  filtersInitializedForHdr.value = m.hdrId
}

watch(
  [hdrId, userId],
  () => {
    filtersInitializedForHdr.value = null
    expandedRows.value = {}
    searchInput.value = ''
    debouncedSearch.value = ''
    loadPersistedUiPrefs()
    if (meta.value && meta.value.hdrId === hdrId.value) {
      initializeFiltersFromMeta()
    }
  },
  { immediate: true }
)

watch(meta, (m) => {
  if (m && filtersInitializedForHdr.value !== m.hdrId) {
    initializeFiltersFromMeta()
  }
})

// Debounce search (300ms)
watch(searchInput, (val) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    debouncedSearch.value = val.trim().slice(0, 100)
  }, 300)
})

const missingRequiredFilters = computed(() => {
  const m = meta.value
  if (!m) return true
  if (filtersInitializedForHdr.value !== m.hdrId) return true
  return m.filters.some((f) => f.required && !String(appliedFilters.value[f.name] ?? '').trim())
})

const dateOrderWarning = computed(() => {
  const m = meta.value
  if (!m) return ''
  const dateFilters = m.visibleFilters.filter((f) => f.type === 'date')
  if (dateFilters.length === 2) {
    const fromVal = draftFilters.value[dateFilters[0]!.name]
    const toVal = draftFilters.value[dateFilters[1]!.name]
    if (fromVal && toVal && fromVal > toVal) {
      return `"${dateFilters[0]!.label}" is after "${dateFilters[1]!.label}".`
    }
  }
  return ''
})

const isTwoDateFilterMode = computed(() => {
  const vf = meta.value?.visibleFilters ?? []
  return vf.length === 2 && vf[0]?.type === 'date' && vf[1]?.type === 'date'
})

const dateChipLabel = computed(() => {
  const vf = meta.value?.visibleFilters ?? []
  if (!isTwoDateFilterMode.value) return ''
  const from = appliedFilters.value[vf[0]!.name]
  const to = appliedFilters.value[vf[1]!.name]
  const fromStr = from ? toDisplay(from, 'date', 0) : 'Start'
  const toStr = to ? toDisplay(to, 'date', 0) : 'End'
  return `${fromStr} to ${toStr}`
})

const nonDefaultFilterCount = computed(() => {
  const m = meta.value
  if (!m) return 0
  let count = 0
  for (const f of m.visibleFilters) {
    const def = f.default ?? ''
    if (String(appliedFilters.value[f.name] ?? '') !== def) count++
  }
  return count
})

const sortableColumns = computed(() =>
  (meta.value?.visibleColumns ?? []).filter((c) => SORTABLE_TYPES.has(c.type))
)

// 2. Infinite query for rows
const rowsQueryKey = computed(() => [
  'rows',
  hdrId.value,
  appliedFilters.value,
  debouncedSearch.value,
  sortParam.value,
])

const rowsQuery = useInfiniteQuery({
  queryKey: rowsQueryKey,
  enabled: computed(() => !!meta.value && !missingRequiredFilters.value),
  initialPageParam: null as string | null,
  queryFn: async ({ pageParam }) => {
    const params: Record<string, unknown> = {
      pageSize: 50,
    }
    for (const [k, v] of Object.entries(appliedFilters.value)) {
      const normalized = String(v ?? '').trim()
      if (normalized !== '') params[k] = normalized
    }
    if (debouncedSearch.value) params.q = debouncedSearch.value
    if (sortParam.value) params.sort = sortParam.value
    if (pageParam) params.cursor = pageParam
    return getBrowserRows(hdrId.value, params)
  },
  getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
  staleTime: 0,
})

// Reset silently on invalid_cursor
watch(
  () => rowsQuery.error.value,
  (err) => {
    if (err instanceof ApiError && err.code === 'invalid_cursor') {
      queryClient.removeQueries({ queryKey: rowsQueryKey.value })
      void rowsQuery.refetch()
    }
  }
)

const rows = computed<AdaptedRow[]>(() => {
  const m = meta.value
  if (!m || !rowsQuery.data.value) return []
  return rowsQuery.data.value.pages.flatMap((page) => adaptRows(page.items, m.rowKey))
})

const isTransientRowsError = computed(() => {
  const err = rowsQuery.error.value
  return (
    err instanceof ApiError &&
    (err.code === 'db_unavailable' || err.code === 'query_timeout') &&
    rows.value.length > 0
  )
})

const canOpenRow = computed(() => meta.value?.detailHdrId != null)
const canAddRecord = computed(() => meta.value?.canAdd === true && meta.value?.detailHdrId != null)
const canRemoveRecord = computed(
  () => meta.value?.canRemove === true && meta.value?.detailHdrId != null
)

function isRowInFlow(row: AdaptedRow): boolean {
  const seq = row.docflow_seq
  return seq !== undefined && seq !== null && Number(seq) !== 0
}

function rowDisplayTitle(row: AdaptedRow): string {
  if (meta.value?.layout.title) {
    return formatCell(row, meta.value.layout.title) || `New entry #${row.__key}`
  }
  return `Entry #${row.__key}`
}

function requestDeleteRow(row: AdaptedRow) {
  if (!canRemoveRecord.value || isRowInFlow(row) || deletingRow.value) return
  pendingDeleteRow.value = row
}

async function confirmDeleteRow() {
  const row = pendingDeleteRow.value
  const m = meta.value
  if (!row || !m || deletingRow.value) return

  deletingRow.value = true
  const rowId = row.__key as string | number
  try {
    await deleteBrowserRow(hdrId.value, rowId)
    pendingDeleteRow.value = null
    if (m.detailHdrId != null) {
      const numericId = Number(rowId)
      if (Number.isFinite(numericId)) {
        await deleteDraft(userId.value, m.detailHdrId, numericId)
        queryClient.removeQueries({ queryKey: ['flow', m.detailHdrId, numericId] })
      }
    }
    await queryClient.invalidateQueries({ queryKey: ['rows', hdrId.value] })
    uiStore.showToast('Record deleted', 'success')
  } catch (err: unknown) {
    pendingDeleteRow.value = null
    if (err instanceof ApiError) {
      if (err.isWritesDisabled) {
        uiStore.showToast('Deleting is turned off on this server.', 'error', err.requestId)
      } else if (err.isRoleNotAllowed || err.code === 'forbidden') {
        uiStore.showToast('You do not have permission to delete this record.', 'error', err.requestId)
      } else if (err.code === 'conflict' || err.status === 409) {
        uiStore.showToast(
          'This document is locked or referenced by another record and cannot be deleted.',
          'error',
          err.requestId
        )
        void rowsQuery.refetch()
      } else if (err.code === 'not_found' || err.status === 404) {
        uiStore.showToast('Record was already deleted.', 'info', err.requestId)
        void queryClient.invalidateQueries({ queryKey: ['rows', hdrId.value] })
      } else {
        uiStore.showToast(err.userMessage, 'error', err.requestId)
      }
    } else {
      uiStore.showToast('Failed to delete record.', 'error')
    }
  } finally {
    deletingRow.value = false
  }
}

function applyFilters() {
  const normalized: Record<string, string> = {}
  for (const [k, v] of Object.entries(draftFilters.value)) {
    normalized[k] = v === null || v === undefined ? '' : String(v)
  }
  draftFilters.value = { ...normalized }
  appliedFilters.value = { ...normalized }
  if (typeof localStorage !== 'undefined' && meta.value) {
    const changed: Record<string, string> = {}
    for (const f of meta.value.visibleFilters) {
      const def = f.default ?? ''
      const cur = String(appliedFilters.value[f.name] ?? '')
      if (cur !== def) changed[f.name] = cur
    }
    if (Object.keys(changed).length > 0) {
      localStorage.setItem(storageKey('filters'), JSON.stringify(changed))
    } else {
      localStorage.removeItem(storageKey('filters'))
    }
  }
  isFilterSheetOpen.value = false
}

function resetFilters() {
  if (!meta.value) return
  const defaults: Record<string, string> = {}
  for (const f of meta.value.filters) {
    defaults[f.name] = f.default ?? ''
  }
  draftFilters.value = { ...defaults }
  appliedFilters.value = { ...defaults }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(storageKey('filters'))
  }
  isFilterSheetOpen.value = false
}

function toggleColumnSort(col: AdaptedColumn) {
  if (!SORTABLE_TYPES.has(col.type)) return
  const currentAsc = `${col.name}:asc`
  const currentDesc = `${col.name}:desc`
  if (sortParam.value === currentAsc) {
    saveSort(currentDesc)
  } else if (sortParam.value === currentDesc) {
    saveSort('')
  } else {
    saveSort(currentAsc)
  }
}

function toggleExpand(rowKey: string) {
  expandedRows.value[rowKey] = !expandedRows.value[rowKey]
}

function openRow(row: AdaptedRow) {
  if (!meta.value?.detailHdrId) return
  void router.push({
    path: `/f/${meta.value.detailHdrId}/${String(row.__key)}`,
    query: {
      fromBrowser: String(hdrId.value),
      canRemove: meta.value.canRemove ? '1' : '0',
    },
  })
}

function addNew() {
  if (!meta.value?.detailHdrId) return
  void router.push(`/f/${meta.value.detailHdrId}/new`)
}

function getColumn(name: string): AdaptedColumn | undefined {
  return meta.value?.columnMap.get(name)
}

function formatCell(row: AdaptedRow, colName: string): string {
  const col = getColumn(colName)
  const raw = row[colName] as Cell
  if (!col) return raw == null ? '' : String(raw)
  return toDisplay(raw, col.type, col.scale ?? (col.type === 'money' || col.type === 'number' ? 2 : 0))
}

function getBadgeProps(row: AdaptedRow, colName: string): { text: string; color: string | null } | null {
  const raw = row[colName]
  if (raw === null || raw === undefined || raw === '') return null
  const col = getColumn(colName)
  if (col?.type === 'boolean') {
    return { text: raw ? 'Yes' : 'No', color: raw ? 'green' : 'gray' }
  }
  if (typeof raw === 'string') {
    const parsed = parseFlowState(raw)
    if (!parsed.text) return null
    return parsed
  }
  return { text: String(raw), color: null }
}

function isNumericCol(col: AdaptedColumn): boolean {
  return col.type === 'money' || col.type === 'number' || col.type === 'integer'
}

function isHtmlBadgeCell(row: AdaptedRow, col: AdaptedColumn): boolean {
  const val = row[col.name]
  return (
    (typeof val === 'string' && val.includes('<')) ||
    /flow|state|status/i.test(col.name)
  )
}

function clampedWidth(col: AdaptedColumn): string | undefined {
  if (!col.width) return undefined
  const px = Math.min(360, Math.max(60, col.width))
  return `${px}px`
}

function setupObserver() {
  if (typeof IntersectionObserver === 'undefined') return
  if (observer) observer.disconnect()
  observer = new IntersectionObserver(
    (entries) => {
      if (
        entries.some((e) => e.isIntersecting) &&
        rowsQuery.hasNextPage.value &&
        !rowsQuery.isFetchingNextPage.value
      ) {
        void rowsQuery.fetchNextPage()
      }
    },
    { rootMargin: '200px' }
  )
  if (loadMoreSentinel.value) {
    observer.observe(loadMoreSentinel.value)
  }
}

watch(loadMoreSentinel, (el) => {
  if (el) setupObserver()
})

onMounted(() => {
  setupObserver()
})

onUnmounted(() => {
  if (observer) observer.disconnect()
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <div class="max-w-6xl mx-auto p-4 sm:p-6 space-y-4 pb-24">
    <!-- Header & Actions -->
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100 truncate">
          {{ meta?.caption || 'Browser' }}
        </h2>
        <p class="text-xs text-gray-500 mt-0.5">Screen #{{ hdrId }}</p>
      </div>

      <div class="flex items-center gap-2 flex-shrink-0">
        <!-- View Mode Toggle (Tablet/Desktop) -->
        <div
          v-if="meta"
          class="hidden md:flex items-center rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-0.5"
        >
          <button
            type="button"
            @click="saveViewMode('table')"
            class="p-2 rounded-md transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            :class="viewMode === 'table' ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300' : 'text-gray-500 hover:text-gray-700'"
            :aria-pressed="viewMode === 'table'"
            aria-label="Table view"
            title="Table view"
          >
            <TableIcon class="w-4 h-4" />
          </button>
          <button
            type="button"
            @click="saveViewMode('cards')"
            class="p-2 rounded-md transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
            :class="viewMode === 'cards' ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300' : 'text-gray-500 hover:text-gray-700'"
            :aria-pressed="viewMode === 'cards'"
            aria-label="Cards view"
            title="Cards view"
          >
            <LayoutGrid class="w-4 h-4" />
          </button>
        </div>

        <!-- Refresh -->
        <button
          type="button"
          @click="rowsQuery.refetch()"
          :disabled="rowsQuery.isFetching.value"
          class="p-2 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-50"
          aria-label="Refresh list"
          title="Refresh"
        >
          <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': rowsQuery.isFetching.value }" />
        </button>

        <!-- Browser Commands Overflow (feature-flagged) -->
        <CommandBar
          v-if="meta"
          :hdrId="hdrId"
          :commands="meta.commands"
          mode="browser"
          @refresh="rowsQuery.refetch()"
        />

        <!-- Desktop Add New Button -->
        <Button
          v-if="canAddRecord"
          @click="addNew"
          variant="primary"
          class="hidden sm:inline-flex gap-2"
        >
          <Plus class="w-4 h-4" />
          <span>Add New</span>
        </Button>
      </div>
    </div>

    <!-- Meta Loading Skeleton -->
    <div v-if="metaQuery.isLoading.value" class="space-y-4">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-xl" v-for="i in 3" :key="i" />
    </div>

    <!-- Meta Error State -->
    <ErrorState
      v-else-if="metaQuery.error.value"
      :error="metaQuery.error.value"
      :onRetry="() => metaQuery.refetch()"
    />

    <template v-else-if="meta">
      <!-- Mobile Filter Chip (DateRangeChip or Filters Button) -->
      <div v-if="meta.visibleFilters.length > 0" class="sm:hidden flex items-center gap-2">
        <button
          v-if="isTwoDateFilterMode"
          type="button"
          @click="isFilterSheetOpen = true"
          class="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-200 min-h-[44px] w-full justify-between"
        >
          <span class="flex items-center gap-2 truncate">
            <Calendar class="w-4 h-4 text-brand-600 flex-shrink-0" />
            <span class="truncate">{{ dateChipLabel }}</span>
          </span>
          <span class="text-xs text-brand-600 font-semibold">Change</span>
        </button>

        <button
          v-else
          type="button"
          @click="isFilterSheetOpen = true"
          class="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm font-medium text-gray-700 dark:text-gray-200 min-h-[44px]"
        >
          <Filter class="w-4 h-4 text-brand-600" />
          <span>Filters</span>
          <span
            v-if="nonDefaultFilterCount > 0"
            class="px-1.5 py-0.5 text-xs rounded-full bg-brand-600 text-white"
          >
            {{ nonDefaultFilterCount }}
          </span>
        </button>
      </div>

      <!-- Tablet / Desktop Inline Filters -->
      <div
        v-if="meta.visibleFilters.length > 0"
        class="hidden sm:block bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-3"
      >
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div v-for="filter in meta.visibleFilters" :key="filter.name">
            <label
              :for="`filter-${filter.name}`"
              class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              {{ filter.label }}
              <span v-if="filter.required" class="text-red-500">*</span>
            </label>
            <input
              :id="`filter-${filter.name}`"
              v-model="draftFilters[filter.name]"
              :type="filter.type === 'date' ? 'date' : filter.type === 'integer' || filter.type === 'number' ? 'number' : 'text'"
              :inputmode="filter.type === 'number' ? 'decimal' : filter.type === 'integer' ? 'numeric' : undefined"
              @keydown.enter="applyFilters"
              class="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[40px]"
            />
          </div>
        </div>
        <p v-if="dateOrderWarning" class="text-xs text-amber-600 dark:text-amber-400">
          {{ dateOrderWarning }}
        </p>
        <div class="flex items-center justify-end gap-2">
          <Button @click="resetFilters" size="sm" variant="secondary">Reset</Button>
          <Button @click="applyFilters" size="sm" variant="primary">Apply Filters</Button>
        </div>
      </div>

      <!-- Search & Sort Bar -->
      <div class="flex flex-col sm:flex-row gap-2">
        <div class="relative flex-1">
          <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            v-model="searchInput"
            type="search"
            maxlength="100"
            placeholder="Search records..."
            aria-label="Search records"
            class="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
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

        <div v-if="sortableColumns.length > 0" class="flex items-center gap-1.5 sm:w-56">
          <ArrowUpDown class="w-4 h-4 text-gray-400 flex-shrink-0 hidden sm:block" />
          <select
            :value="sortParam"
            @change="saveSort(($event.target as HTMLSelectElement).value)"
            aria-label="Sort records"
            class="w-full px-3 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
          >
            <option value="">Default order</option>
            <template v-for="col in sortableColumns" :key="col.name">
              <option :value="`${col.name}:asc`">{{ col.caption || col.name }} (Asc)</option>
              <option :value="`${col.name}:desc`">{{ col.caption || col.name }} (Desc)</option>
            </template>
          </select>
        </div>
      </div>

      <!-- Transient Banner (keeps old list visible on db_unavailable / query_timeout) -->
      <div
        v-if="isTransientRowsError"
        class="flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200"
      >
        <span>{{ (rowsQuery.error.value as ApiError).userMessage }}</span>
        <Button size="sm" variant="secondary" @click="rowsQuery.refetch()">Retry</Button>
      </div>

      <!-- Missing Required Filters Prompt -->
      <EmptyState
        v-if="missingRequiredFilters"
        title="Filters required"
        message="Please enter all required filter values to load documents."
      >
        <Button size="sm" variant="primary" class="mt-3 sm:hidden" @click="isFilterSheetOpen = true">
          Set Filters
        </Button>
      </EmptyState>

      <!-- Rows First-Page Loading -->
      <div v-else-if="rowsQuery.isLoading.value" class="space-y-3">
        <Skeleton className="h-24 w-full rounded-xl" v-for="i in 3" :key="i" />
      </div>

      <!-- Rows Fatal Error (no cached rows) -->
      <ErrorState
        v-else-if="rowsQuery.error.value && !isTransientRowsError"
        :error="rowsQuery.error.value"
        :onRetry="() => rowsQuery.refetch()"
      />

      <!-- Empty List -->
      <EmptyState
        v-else-if="rows.length === 0"
        title="No documents for these filters"
        message="Try adjusting your date range or search query."
      >
        <Button
          v-if="meta.visibleFilters.length > 0"
          size="sm"
          variant="secondary"
          class="mt-3"
          @click="isFilterSheetOpen = true"
        >
          Change filters
        </Button>
      </EmptyState>

      <!-- Rows Display -->
      <template v-else>
        <!-- Desktop Table View -->
        <div
          v-if="viewMode === 'table'"
          class="hidden md:block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden"
        >
          <div class="overflow-x-auto max-h-[70vh]">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-800 text-sm">
              <thead class="bg-gray-50 dark:bg-gray-800/80 sticky top-0 z-10">
                <tr>
                  <th
                    v-for="col in meta.visibleColumns"
                    :key="col.name"
                    scope="col"
                    :style="{ minWidth: clampedWidth(col) }"
                    class="px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider select-none"
                    :class="[
                      isNumericCol(col) ? 'text-right' : 'text-left',
                      SORTABLE_TYPES.has(col.type) ? 'cursor-pointer hover:text-gray-800 dark:hover:text-gray-200' : '',
                    ]"
                    @click="toggleColumnSort(col)"
                  >
                    <span class="inline-flex items-center gap-1">
                      <span>{{ col.caption || col.name }}</span>
                      <span v-if="sortParam === `${col.name}:asc`" aria-label="Sorted ascending">↑</span>
                      <span v-else-if="sortParam === `${col.name}:desc`" aria-label="Sorted descending">↓</span>
                    </span>
                  </th>
                  <th
                    v-if="canRemoveRecord"
                    scope="col"
                    class="px-3 py-3 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider w-16"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr
                  v-for="row in rows"
                  :key="String(row.__key)"
                  @click="openRow(row)"
                  :class="canOpenRow ? 'hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer' : ''"
                >
                  <td
                    v-for="col in meta.visibleColumns"
                    :key="col.name"
                    class="px-4 py-3 whitespace-nowrap text-gray-900 dark:text-gray-100"
                    :class="isNumericCol(col) ? 'text-right tabular-nums font-medium' : 'text-left'"
                  >
                    <template v-if="isHtmlBadgeCell(row, col)">
                      <Badge
                        v-if="getBadgeProps(row, col.name)"
                        :text="getBadgeProps(row, col.name)!.text"
                        :color="getBadgeProps(row, col.name)!.color"
                      />
                    </template>
                    <template v-else-if="col.name === meta.layout.title && !row[col.name]">
                      New entry #{{ row.__key }}
                    </template>
                    <template v-else>
                      {{ formatCell(row, col.name) }}
                    </template>
                  </td>
                  <td v-if="canRemoveRecord" class="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      :disabled="isRowInFlow(row)"
                      :title="isRowInFlow(row) ? 'Document is already in flow' : 'Delete record'"
                      aria-label="Delete record"
                      @click.stop="requestDeleteRow(row)"
                      class="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Cards List (Always on phone/sm; on md+ when viewMode === 'cards') -->
        <div :class="viewMode === 'table' ? 'md:hidden space-y-3' : 'space-y-3'">
          <article
            v-for="row in rows"
            :key="String(row.__key)"
            @click="openRow(row)"
            :data-row-key="String(row.__key)"
            class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 space-y-2.5 transition-colors"
            :class="canOpenRow ? 'hover:border-brand-600 cursor-pointer' : 'cursor-default'"
          >
            <!-- Row 1: Title & Date -->
            <div class="flex items-start justify-between gap-2">
              <span class="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                {{
                  meta.layout.title
                    ? (formatCell(row, meta.layout.title) || `New entry #${row.__key}`)
                    : `Entry #${row.__key}`
                }}
              </span>
              <span
                v-if="meta.layout.date"
                class="text-xs text-gray-500 dark:text-gray-400 flex-shrink-0 tabular-nums"
              >
                {{ formatCell(row, meta.layout.date) }}
              </span>
            </div>

            <!-- Row 2: Subtitle -->
            <div
              v-if="meta.layout.subtitle && row[meta.layout.subtitle]"
              class="text-xs text-gray-600 dark:text-gray-400 truncate"
            >
              {{ formatCell(row, meta.layout.subtitle) }}
            </div>

            <!-- Row 3: Badges & Metrics -->
            <div
              v-if="meta.layout.badge.length > 0 || meta.layout.metrics.length > 0"
              class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800"
            >
              <div class="flex flex-wrap items-center gap-1.5">
                <template v-for="badgeCol in meta.layout.badge" :key="badgeCol">
                  <Badge
                    v-if="getBadgeProps(row, badgeCol)"
                    :text="getBadgeProps(row, badgeCol)!.text"
                    :color="getBadgeProps(row, badgeCol)!.color"
                  />
                </template>
              </div>
              <div class="flex flex-wrap items-center justify-end gap-3 ml-auto">
                <div
                  v-for="metricCol in meta.layout.metrics"
                  :key="metricCol"
                  class="text-right"
                >
                  <span class="text-[11px] text-gray-500 dark:text-gray-400 mr-1">
                    {{ getColumn(metricCol)?.caption || metricCol }}:
                  </span>
                  <span class="text-sm font-bold text-gray-900 dark:text-gray-100 tabular-nums">
                    {{ formatCell(row, metricCol) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Row 4: Collapsible Details & Row Delete Action -->
            <div v-if="meta.layout.details.length > 0 || canRemoveRecord" class="pt-1">
              <div class="flex items-center justify-between gap-2">
                <button
                  v-if="meta.layout.details.length > 0"
                  type="button"
                  @click.stop="toggleExpand(String(row.__key))"
                  class="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline py-1"
                  :aria-expanded="Boolean(expandedRows[String(row.__key)])"
                >
                  <ChevronUp v-if="expandedRows[String(row.__key)]" class="w-3.5 h-3.5" />
                  <ChevronDown v-else class="w-3.5 h-3.5" />
                  <span>{{ expandedRows[String(row.__key)] ? 'Hide details' : 'Show more' }}</span>
                </button>
                <span v-else />

                <button
                  v-if="canRemoveRecord"
                  type="button"
                  :disabled="isRowInFlow(row)"
                  :title="isRowInFlow(row) ? 'Document is already in flow' : 'Delete record'"
                  aria-label="Delete record"
                  @click.stop="requestDeleteRow(row)"
                  class="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 px-2 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed min-h-[36px]"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>

              <dl
                v-if="meta.layout.details.length > 0 && expandedRows[String(row.__key)]"
                class="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs"
              >
                <template v-for="detailCol in meta.layout.details" :key="detailCol">
                  <dt class="text-gray-500 dark:text-gray-400 truncate">
                    {{ getColumn(detailCol)?.caption || detailCol }}
                  </dt>
                  <dd class="text-gray-900 dark:text-gray-100 text-right truncate tabular-nums">
                    {{ formatCell(row, detailCol) || '—' }}
                  </dd>
                </template>
              </dl>
            </div>
          </article>
        </div>

        <!-- Infinite Scroll Sentinel & Load More Fallback -->
        <div ref="loadMoreSentinel" class="pt-4 flex flex-col items-center justify-center gap-3">
          <Skeleton v-if="rowsQuery.isFetchingNextPage.value" className="h-16 w-full rounded-xl" />
          <Button
            v-else-if="rowsQuery.hasNextPage.value"
            variant="secondary"
            size="sm"
            @click="rowsQuery.fetchNextPage()"
          >
            Load more
          </Button>
          <p v-else class="text-xs text-gray-400 dark:text-gray-500">End of list</p>
        </div>
      </template>

      <!-- Mobile Filter Sheet -->
      <BottomSheet :isOpen="isFilterSheetOpen" title="Filters" @close="isFilterSheetOpen = false">
        <div class="space-y-4">
          <div v-for="filter in meta.visibleFilters" :key="filter.name">
            <label
              :for="`sheet-filter-${filter.name}`"
              class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              {{ filter.label }}
              <span v-if="filter.required" class="text-red-500">*</span>
            </label>
            <input
              :id="`sheet-filter-${filter.name}`"
              v-model="draftFilters[filter.name]"
              :type="filter.type === 'date' ? 'date' : filter.type === 'integer' || filter.type === 'number' ? 'number' : 'text'"
              :inputmode="filter.type === 'number' ? 'decimal' : filter.type === 'integer' ? 'numeric' : undefined"
              class="w-full px-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-base text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
            />
          </div>
          <p v-if="dateOrderWarning" class="text-xs text-amber-600 dark:text-amber-400">
            {{ dateOrderWarning }}
          </p>
          <div class="flex justify-end gap-2 pt-2">
            <Button variant="secondary" @click="resetFilters">Reset</Button>
            <Button variant="primary" @click="applyFilters">Apply</Button>
          </div>
        </div>
      </BottomSheet>

      <!-- Delete Confirmation Modal -->
      <Dialog
        :isOpen="pendingDeleteRow !== null"
        :title="pendingDeleteRow ? `Delete ${rowDisplayTitle(pendingDeleteRow)}?` : 'Delete record?'"
        message="This will permanently remove the record and its line items."
        confirmText="Delete"
        cancelText="Cancel"
        danger
        :loading="deletingRow"
        @confirm="confirmDeleteRow"
        @cancel="() => { if (!deletingRow) pendingDeleteRow = null }"
      />

      <!-- Mobile Floating Action Button (+) -->
      <button
        v-if="canAddRecord"
        type="button"
        @click="addNew"
        aria-label="Add New"
        class="sm:hidden fixed right-4 bottom-6 z-30 w-14 h-14 rounded-full bg-brand-600 text-white shadow-lg hover:bg-brand-700 active:scale-95 transition-all flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
      >
        <Plus class="w-6 h-6" />
      </button>
    </template>
  </div>
</template>
