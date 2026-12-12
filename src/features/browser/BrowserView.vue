<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getBrowserMeta, getBrowserRows } from '../../api/endpoints/browser'
import { adaptBrowserMeta, type AdaptedBrowserMeta } from '../../api/adapters/browser'
import { adaptRows } from '../../api/adapters/rows'
import { toDisplay } from '../../api/adapters/value'
import { parseFlowState } from '../../lib/html'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/Button.vue'
import { Plus, Search, ChevronRight, ChevronDown, Filter } from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const hdrId = computed(() => Number(route.params.hdrId))

const loadingMeta = ref(true)
const loadingRows = ref(true)
const error = ref<any>(null)
const meta = ref<AdaptedBrowserMeta | null>(null)
const rows = ref<any[]>([])
const hasMore = ref(false)
const nextCursor = ref<string | null>(null)

const filterValues = ref<Record<string, string>>({})
const searchQuery = ref('')
const expandedRows = ref<Record<string, boolean>>({})

async function loadBrowser() {
  loadingMeta.value = true
  loadingRows.value = true
  error.value = null
  try {
    meta.value = adaptBrowserMeta(await getBrowserMeta(hdrId.value))
    const defaults: Record<string, string> = {}
    meta.value.filters?.forEach((f) => {
      if (f.default) defaults[f.name] = f.default
    })
    filterValues.value = defaults

    const missingRequired = meta.value.filters?.some((f) => f.required && !defaults[f.name]) ?? false
    if (!missingRequired) {
      await fetchRows()
    } else {
      loadingRows.value = false
    }
  } catch (err) {
    error.value = err
  } finally {
    loadingMeta.value = false
  }
}

watch(hdrId, () => {
  loadBrowser()
}, { immediate: true })

async function fetchRows(reset = true) {
  if (!meta.value) return
  loadingRows.value = true
  try {
    const params: any = {
      pageSize: 50,
      q: searchQuery.value || undefined,
      ...filterValues.value,
    }
    if (!reset && nextCursor.value) {
      params.cursor = nextCursor.value
    }

    const res = await getBrowserRows(hdrId.value, params)
    const adapted = adaptRows(res.items, meta.value.rowKey)
    if (reset) {
      rows.value = adapted
    } else {
      rows.value.push(...adapted)
    }
    hasMore.value = res.hasMore
    nextCursor.value = res.nextCursor
  } catch (err: any) {
    if (err.code === 'invalid_cursor') {
      nextCursor.value = null
      await fetchRows(true)
    } else {
      error.value = err
    }
  } finally {
    loadingRows.value = false
  }
}

function applyFilters() {
  fetchRows(true)
}

function toggleExpand(rowKey: string) {
  expandedRows.value[rowKey] = !expandedRows.value[rowKey]
}

function openRow(row: any) {
  if (!meta.value?.detailHdrId) return
  router.push(`/f/${meta.value.detailHdrId}/${row.__key}`)
}

function addNew() {
  if (!meta.value?.detailHdrId) return
  router.push(`/f/${meta.value.detailHdrId}/new`)
}
</script>

<template>
  <div class="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
    <!-- Header & Actions -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100">{{ meta?.caption || 'Browser' }}</h2>
        <p class="text-xs text-gray-500 mt-0.5">ID: {{ hdrId }}</p>
      </div>

      <Button
        v-if="meta?.canAdd && meta?.detailHdrId"
        @click="addNew"
        variant="primary"
        class="gap-2"
      >
        <Plus class="w-4 h-4" />
        <span>Add New</span>
      </Button>
    </div>

    <!-- Filters & Search Bar -->
    <div v-if="meta?.filters && meta.filters.length > 0" class="bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div v-for="filter in meta.filters" :key="filter.name">
          <label class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">{{ filter.label }}</label>
          <input
            v-model="filterValues[filter.name]"
            :type="filter.type === 'date' ? 'date' : 'text'"
            class="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[40px]"
          />
        </div>
      </div>
      <div class="flex justify-end">
        <Button @click="applyFilters" size="sm">Apply Filters</Button>
      </div>
    </div>

    <!-- Search -->
    <div class="relative">
      <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      <input
        v-model="searchQuery"
        @input="fetchRows(true)"
        type="search"
        placeholder="Search records..."
        class="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
      />
    </div>

    <!-- Loading -->
    <div v-if="loadingMeta || loadingRows" class="space-y-4">
      <Skeleton className="h-24 w-full rounded-xl" v-for="i in 3" :key="i" />
    </div>

    <!-- Error -->
    <ErrorState v-else-if="error" :error="error" :onRetry="() => fetchRows(true)" />

    <!-- Empty -->
    <EmptyState v-else-if="rows.length === 0" title="No records found" message="No records match your filters or search query." />

    <!-- Cards List (Mobile & Default) -->
    <div v-else class="space-y-3">
      <div
        v-for="row in rows"
        :key="row.__key"
        @click="openRow(row)"
        class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 hover:border-brand-600 transition-colors cursor-pointer space-y-3"
      >
        <div class="flex items-center justify-between">
          <span class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {{ meta?.layout?.title ? row[meta.layout.title] || `New entry #${row.__key}` : row.__key }}
          </span>
          <span class="text-xs text-gray-500">
            {{ meta?.layout?.date ? toDisplay(row[meta.layout.date], 'date', 0) : '' }}
          </span>
        </div>

        <div v-if="meta?.layout?.subtitle && row[meta.layout.subtitle]" class="text-xs text-gray-600 dark:text-gray-400 truncate">
          {{ row[meta.layout.subtitle] }}
        </div>

        <!-- Badges & Metrics -->
        <div class="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
          <div class="flex items-center gap-2">
            <template v-for="badgeCol in meta?.layout?.badge || []" :key="badgeCol">
              <Badge v-if="row[badgeCol]" :text="parseFlowState(row[badgeCol]).text" :color="parseFlowState(row[badgeCol]).color" />
            </template>
          </div>
          <div class="text-sm font-bold text-gray-900 dark:text-gray-100">
            <template v-for="metricCol in meta?.layout?.metrics || []" :key="metricCol">
              {{ toDisplay(row[metricCol], 'money', 2) }}
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
