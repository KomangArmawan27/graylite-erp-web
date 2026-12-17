<script setup lang="ts">
import { ref, computed } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  getAdminLint,
  getAdminMetrics,
  refreshAdminCache,
  getHealthDb,
} from '../../api/endpoints/admin'
import { ApiError } from '../../api/errors'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import Button from '../../components/ui/Button.vue'
import Badge from '../../components/ui/Badge.vue'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import { RefreshCw, ShieldAlert, Activity, Database, Wrench } from '@lucide/vue'

const authStore = useAuthStore()
const uiStore = useUiStore()
const queryClient = useQueryClient()

const isAdmin = computed(
  () => authStore.user?.roles?.some((r) => r.toLowerCase() === 'admin') ?? false
)

const lintLevelFilter = ref<'all' | 'error' | 'warning' | 'info'>('all')
const refreshingCache = ref(false)

const healthQuery = useQuery({
  queryKey: ['admin', 'health-db'],
  enabled: isAdmin,
  queryFn: getHealthDb,
  staleTime: 0,
  retry: false,
})

const metricsQuery = useQuery({
  queryKey: ['admin', 'metrics'],
  enabled: isAdmin,
  queryFn: getAdminMetrics,
  staleTime: 0,
})

const lintQuery = useQuery({
  queryKey: ['admin', 'lint'],
  enabled: isAdmin,
  queryFn: getAdminLint,
  staleTime: 0,
})

const sortedRoutes = computed(() => {
  const routes = metricsQuery.data.value?.routes ?? {}
  return Object.entries(routes)
    .map(([route, stats]) => ({ route, ...stats }))
    .sort((a, b) => b.p95Ms - a.p95Ms)
})

const cacheCards = computed(() => {
  const cache = metricsQuery.data.value?.cache ?? {}
  return Object.entries(cache).map(([name, stat]) => {
    const total = stat.hits + stat.misses
    const rate = total > 0 ? Math.round((stat.hits / total) * 100) : 0
    return { name, hits: stat.hits, misses: stat.misses, rate }
  })
})

const poolEntries = computed(() => Object.entries(metricsQuery.data.value?.pools ?? {}))

const filteredLintReports = computed(() => {
  const list = lintQuery.data.value?.reports ?? []
  if (lintLevelFilter.value === 'all') return list
  return list.filter((r) => r.level.toLowerCase() === lintLevelFilter.value)
})

const dbConnected = computed(
  () =>
    !healthQuery.error.value &&
    healthQuery.data.value?.status === 'ok' &&
    healthQuery.data.value?.database !== 'unavailable'
)

function lintBadgeColor(level: string): string {
  switch (level.toLowerCase()) {
    case 'error':
      return 'red'
    case 'warning':
      return 'orange'
    default:
      return 'gray'
  }
}

async function handleRefreshCache() {
  if (refreshingCache.value) return
  refreshingCache.value = true
  try {
    const res = await refreshAdminCache()
    await queryClient.invalidateQueries({ queryKey: ['menu'] })
    await queryClient.invalidateQueries({ queryKey: ['meta'] })
    const count = res.cachesCleared ?? 0
    uiStore.showToast(`Cleared ${count} backend caches`, 'success')
    void metricsQuery.refetch()
    void lintQuery.refetch()
  } catch (err: unknown) {
    const msg = err instanceof ApiError ? err.userMessage : 'Failed to refresh backend cache.'
    uiStore.showToast(msg, 'error', err instanceof ApiError ? err.requestId : undefined)
  } finally {
    refreshingCache.value = false
  }
}

function refreshAll() {
  void healthQuery.refetch()
  void metricsQuery.refetch()
  void lintQuery.refetch()
}
</script>

<template>
  <div class="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100">Admin Diagnostics</h2>
        <p class="text-xs text-gray-500 mt-0.5">Backend health, latency metrics, cache controls, and config linter</p>
      </div>

      <div v-if="isAdmin" class="flex items-center gap-2">
        <Button type="button" size="sm" variant="secondary" @click="refreshAll" class="gap-1.5">
          <RefreshCw class="w-4 h-4" />
          <span>Refresh All</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          :loading="refreshingCache"
          @click="handleRefreshCache"
          class="gap-1.5"
        >
          <Wrench class="w-4 h-4" />
          <span>Refresh Config Cache</span>
        </Button>
      </div>
    </div>

    <!-- Non-Admin Guard -->
    <ErrorState
      v-if="!isAdmin"
      :error="new ApiError(403, 'role_not_allowed', 'Admin role is required to access diagnostics.')"
    />

    <template v-else>
      <!-- 1. System Health & Pools -->
      <section class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Database class="w-4 h-4 text-brand-600" />
            <span>System Health & Connection Pools</span>
          </h3>
          <Badge
            v-if="!healthQuery.isLoading.value"
            :text="dbConnected ? 'DB Connected' : 'DB Unavailable'"
            :color="dbConnected ? 'green' : 'red'"
          />
        </div>

        <div v-if="poolEntries.length > 0" class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            v-for="[poolName, info] in poolEntries"
            :key="poolName"
            class="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700"
          >
            <div class="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">
              {{ poolName }} pool
            </div>
            <p class="text-xs font-mono text-gray-700 dark:text-gray-300 break-words">{{ info }}</p>
          </div>
        </div>
      </section>

      <!-- 2. Performance Metrics -->
      <section class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Activity class="w-4 h-4 text-brand-600" />
            <span>Performance Metrics</span>
          </h3>
          <div v-if="metricsQuery.data.value" class="flex items-center gap-2 text-xs">
            <Badge
              :text="`Window: ${metricsQuery.data.value.windowSize}`"
              color="gray"
            />
            <Badge
              :text="`Slow Queries (>1s): ${metricsQuery.data.value.slowQueries}`"
              :color="metricsQuery.data.value.slowQueries > 0 ? 'orange' : 'green'"
            />
          </div>
        </div>

        <Skeleton v-if="metricsQuery.isLoading.value" className="h-32 w-full rounded-xl" />
        <ErrorState
          v-else-if="metricsQuery.error.value"
          :error="metricsQuery.error.value"
          :onRetry="() => metricsQuery.refetch()"
        />
        <template v-else-if="metricsQuery.data.value">
          <!-- Cache Hit Rates -->
          <div v-if="cacheCards.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div
              v-for="c in cacheCards"
              :key="c.name"
              class="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <p class="text-xs font-mono text-gray-700 dark:text-gray-300 truncate">{{ c.name }}</p>
                <p class="text-[11px] text-gray-500 mt-0.5 tabular-nums">
                  {{ c.hits }} hits · {{ c.misses }} misses
                </p>
              </div>
              <span class="text-sm font-bold text-brand-600 tabular-nums">{{ c.rate }}%</span>
            </div>
          </div>

          <!-- Routes Table sorted by p95Ms desc -->
          <div v-if="sortedRoutes.length > 0" class="overflow-x-auto border border-gray-200 dark:border-gray-800 rounded-xl">
            <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-800 text-sm">
              <thead class="bg-gray-50 dark:bg-gray-800/80">
                <tr>
                  <th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Route</th>
                  <th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">Count</th>
                  <th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">p50 (ms)</th>
                  <th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">p95 (ms)</th>
                  <th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">DB p95 (ms)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                <tr v-for="r in sortedRoutes" :key="r.route">
                  <td class="px-4 py-2.5 font-mono text-xs text-gray-900 dark:text-gray-100">{{ r.route }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ r.count }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ r.p50Ms.toFixed(1) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums font-semibold">{{ r.p95Ms.toFixed(1) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ r.dbP95Ms.toFixed(1) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>

      <!-- 3. Config Linter -->
      <section class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <ShieldAlert class="w-4 h-4 text-brand-600" />
            <span>Config Linter ({{ filteredLintReports.length }})</span>
          </h3>

          <div class="flex items-center gap-1.5">
            <button
              v-for="lvl in (['all', 'error', 'warning', 'info'] as const)"
              :key="lvl"
              type="button"
              @click="lintLevelFilter = lvl"
              class="px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors min-h-[36px]"
              :class="
                lintLevelFilter === lvl
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              "
            >
              {{ lvl }}
            </button>
          </div>
        </div>

        <Skeleton v-if="lintQuery.isLoading.value" className="h-24 w-full rounded-xl" />
        <ErrorState
          v-else-if="lintQuery.error.value"
          :error="lintQuery.error.value"
          :onRetry="() => lintQuery.refetch()"
        />
        <p
          v-else-if="filteredLintReports.length === 0"
          class="text-sm text-gray-500 py-4 text-center"
        >
          No lint issues found for this filter.
        </p>
        <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
          <li
            v-for="(report, idx) in filteredLintReports"
            :key="idx"
            class="py-3 flex items-start gap-3"
          >
            <Badge :text="report.level.toUpperCase()" :color="lintBadgeColor(report.level)" />
            <span class="text-sm text-gray-800 dark:text-gray-200 break-words flex-1">
              {{ report.message }}
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
