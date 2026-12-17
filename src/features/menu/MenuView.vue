<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useAuthStore } from '../../stores/auth'
import { useSidebarMenu } from './useMenu'
import { collectTreeKeys } from './adapters'
import Sidebar from '../../components/sidebar/Sidebar.vue'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import { Clock, ChevronRight, Search } from '@lucide/vue'

interface RecentItem {
  hdrId: number
  label: string
}

const authStore = useAuthStore()
const { data: nodes, isLoading, error, refetch } = useSidebarMenu(false)

const userId = computed(() => String(authStore.user?.id ?? 'anon'))
const recentsStorageKey = computed(() => `sidebar.recents.${userId.value}`)
const recentItems = ref<RecentItem[]>([])

function loadRecents() {
  if (typeof localStorage === 'undefined') return
  const saved = localStorage.getItem(recentsStorageKey.value)
  if (!saved) {
    recentItems.value = []
    return
  }
  try {
    const parsed = JSON.parse(saved)
    recentItems.value = Array.isArray(parsed) ? parsed : []
  } catch {
    recentItems.value = []
  }
}

watch(userId, loadRecents, { immediate: true })

const treeIndex = computed(() => collectTreeKeys(nodes.value))

const validRecents = computed(() => {
  if (nodes.value.length === 0) return recentItems.value
  return recentItems.value.filter((r) => treeIndex.value.screensByHdrId.has(r.hdrId))
})

const displayName = computed(() => authStore.user?.name || authStore.user?.login || 'there')
</script>

<template>
  <!-- Mobile / Tablet: full-page menu tree -->
  <div class="lg:hidden h-full">
    <Sidebar :isCollapsed="false" isFullPage />
  </div>

  <!-- Desktop: landing page -->
  <div class="hidden lg:block max-w-4xl mx-auto p-6 space-y-6">
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-2">
      <h2 class="text-2xl font-bold text-gray-900 dark:text-gray-100">
        Welcome back, {{ displayName }}
      </h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2">
        <Search class="w-4 h-4 flex-shrink-0" />
        <span>Choose a screen from the sidebar menu, or press <kbd class="px-1.5 py-0.5 text-xs font-mono bg-gray-100 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">Ctrl+K</kbd> / <kbd class="px-1.5 py-0.5 text-xs font-mono bg-gray-100 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">/</kbd> to search.</span>
      </p>
    </div>

    <div v-if="isLoading" class="grid grid-cols-3 gap-3">
      <Skeleton className="h-16 w-full rounded-xl" v-for="i in 3" :key="i" />
    </div>

    <ErrorState v-else-if="error" :error="error" :onRetry="() => refetch()" />

    <div v-else-if="validRecents.length > 0" class="space-y-3">
      <div class="flex items-center gap-2 text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">
        <Clock class="w-4 h-4" />
        <span>Recent Screens</span>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
        <router-link
          v-for="recent in validRecents"
          :key="recent.hdrId"
          :to="`/b/${recent.hdrId}`"
          class="flex items-center justify-between p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl hover:border-brand-600 transition-colors"
        >
          <span class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
            {{ recent.label }}
          </span>
          <ChevronRight class="w-4 h-4 text-gray-400 flex-shrink-0 ml-2" />
        </router-link>
      </div>
    </div>
  </div>
</template>
