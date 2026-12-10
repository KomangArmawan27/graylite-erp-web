<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { getMenu } from '../../api/endpoints/menu'
import type { MenuItem } from '../../api/schemas/menu'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { Search, ChevronRight, Clock } from '@lucide/vue'

const loading = ref(true)
const error = ref<any>(null)
const items = ref<MenuItem[]>([])
const searchQuery = ref('')
const recentItems = ref<Array<{ hdrId: number; caption: string; module: string; group: string | null }>>([])

onMounted(async () => {
  try {
    const res = await getMenu()
    items.value = res.items
  } catch (err) {
    error.value = err
  } finally {
    loading.value = false
  }

  const savedRecents = localStorage.getItem('graylite_recent_screens')
  if (savedRecents) {
    try {
      recentItems.value = JSON.parse(savedRecents)
    } catch {}
  }
})

const filteredItems = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return items.value
  return items.value.filter(
    (item) =>
      item.caption.toLowerCase().includes(q) ||
      item.module.toLowerCase().includes(q) ||
      (item.group && item.group.toLowerCase().includes(q))
  )
})

const groupedByModule = computed(() => {
  const groups: Record<string, MenuItem[]> = {}
  for (const item of filteredItems.value) {
    const mod = item.module || 'General'
    if (!groups[mod]) groups[mod] = []
    groups[mod].push(item)
  }
  return groups
})

function openScreen(item: MenuItem) {
  const recents = recentItems.value.filter((r) => r.hdrId !== item.hdrId)
  recents.unshift({
    hdrId: item.hdrId,
    caption: item.caption,
    module: item.module,
    group: item.group,
  })
  recentItems.value = recents.slice(0, 8)
  localStorage.setItem('graylite_recent_screens', JSON.stringify(recentItems.value))
}
</script>

<template>
  <div class="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
    <!-- Search Bar -->
    <div class="relative">
      <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
      <input
        v-model="searchQuery"
        type="search"
        placeholder="Search screens..."
        class="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
      />
    </div>

    <!-- Recent Items -->
    <div v-if="recentItems.length > 0 && !searchQuery" class="space-y-3">
      <div class="flex items-center gap-2 text-xs font-semibold text-gray-400 uppercase tracking-wider px-1">
        <Clock class="w-4 h-4" />
        <span>Recent Screens</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <router-link
          v-for="recent in recentItems"
          :key="recent.hdrId"
          :to="`/b/${recent.hdrId}`"
          @click="openScreen({ hdrId: recent.hdrId, caption: recent.caption, module: recent.module, group: recent.group, code: '', type: 'browser', detailHdrId: null })"
          class="flex items-center justify-between p-3.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl hover:border-brand-600 transition-colors"
        >
          <div class="truncate">
            <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{{ recent.caption }}</p>
            <p class="text-xs text-gray-500 truncate">{{ recent.module }} {{ recent.group ? `• ${recent.group}` : '' }}</p>
          </div>
          <ChevronRight class="w-4 h-4 text-gray-400 flex-shrink-0 ml-2" />
        </router-link>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="space-y-4">
      <Skeleton className="h-8 w-48 mb-4" />
      <div class="space-y-2">
        <Skeleton className="h-14 w-full" v-for="i in 4" :key="i" />
      </div>
    </div>

    <!-- Error State -->
    <ErrorState v-else-if="error" :error="error" />

    <!-- Empty State -->
    <EmptyState v-else-if="filteredItems.length === 0" title="No screens found" message="No screens match your search query." />

    <!-- Menu Tree -->
    <div v-else class="space-y-8">
      <div v-for="(modItems, module) in groupedByModule" :key="module" class="space-y-3">
        <h2 class="text-sm font-semibold text-gray-400 uppercase tracking-wider px-1">{{ module }}</h2>
        <div class="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden">
          <router-link
            v-for="item in modItems"
            :key="item.hdrId"
            :to="item.type === 'browser' ? `/b/${item.hdrId}` : '#'"
            @click="openScreen(item)"
            class="flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors min-h-[56px]"
          >
            <div>
              <p class="text-sm font-medium text-gray-900 dark:text-gray-100">{{ item.caption }}</p>
              <p v-if="item.group" class="text-xs text-gray-500 mt-0.5">{{ item.group }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span v-if="item.type !== 'browser'" class="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded">Not available</span>
              <ChevronRight class="w-5 h-5 text-gray-400" />
            </div>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>
