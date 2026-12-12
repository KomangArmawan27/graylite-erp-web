<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useSidebarMenu } from '../../features/menu/useMenu'
import { useAuthStore } from '../../stores/auth'
import type { SidebarNode } from '../../features/menu/adapters'
import SidebarTreeNode from './SidebarTreeNode.vue'
import { features } from '../../config/features'
import { Search, Clock, LogOut, PanelLeftClose, PanelLeftOpen, Eye, EyeOff } from '@lucide/vue'
import Button from '../ui/Button.vue'

const props = defineProps<{
  isCollapsed: boolean
  isMobileDrawer?: boolean
  isOpenMobile?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-collapse'): void
  (e: 'close-mobile'): void
}>()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const showUnsupported = ref(features.menuShowUnsupported)
const { data: nodes, isLoading } = useSidebarMenu(showUnsupported.value)

const searchQuery = ref('')
const expandedKeys = ref<Set<string>>(new Set())
const recentItems = ref<Array<{ hdrId: number; label: string }>>([])

onMounted(() => {
  const savedRecents = localStorage.getItem('graylite_recent_screens')
  if (savedRecents) {
    try {
      recentItems.value = JSON.parse(savedRecents)
    } catch {}
  }

  const savedExpanded = localStorage.getItem('graylite_sidebar_expanded')
  if (savedExpanded) {
    try {
      expandedKeys.value = new Set(JSON.parse(savedExpanded))
    } catch {}
  }
})

// Expand ancestors of active route
watch(() => route.path, (newPath) => {
  if (newPath.startsWith('/b/')) {
    const hdrId = Number(newPath.split('/')[2])
    findAndExpandAncestors(nodes.value ?? [], hdrId)
  }
}, { immediate: true })

function findAndExpandAncestors(list: SidebarNode[], hdrId: number) {
  for (const node of list) {
    if (node.hdrId === hdrId) {
      node.ancestors.forEach((a) => expandedKeys.value.add(a))
      saveExpanded()
      return true
    }
    if (node.children.length > 0) {
      if (findAndExpandAncestors(node.children, hdrId)) {
        node.ancestors.forEach((a) => expandedKeys.value.add(a))
        expandedKeys.value.add(node.key)
        saveExpanded()
        return true
      }
    }
  }
  return false
}

function toggleFolder(key: string) {
  if (expandedKeys.value.has(key)) {
    expandedKeys.value.delete(key)
  } else {
    expandedKeys.value.add(key)
  }
  saveExpanded()
}

function saveExpanded() {
  localStorage.setItem('graylite_sidebar_expanded', JSON.stringify([...expandedKeys.value]))
}

const filteredNodes = computed(() => {
  const list = nodes.value ?? []
  const q = searchQuery.value.toLowerCase().trim()
  if (!q) return list

  function filterNode(node: SidebarNode): SidebarNode | null {
    const matches = node.searchText.includes(q)
    const filteredChildren = node.children.map(filterNode).filter(Boolean) as SidebarNode[]

    if (matches || filteredChildren.length > 0) {
      return {
        ...node,
        children: filteredChildren,
      }
    }
    return null
  }

  return list.map(filterNode).filter(Boolean) as SidebarNode[]
})

function handleSelectScreen(node: SidebarNode) {
  if (node.hdrId && node.label) {
    const recents = recentItems.value.filter((r) => r.hdrId !== node.hdrId)
    recents.unshift({ hdrId: node.hdrId, label: node.label })
    recentItems.value = recents.slice(0, 8)
    localStorage.setItem('graylite_recent_screens', JSON.stringify(recentItems.value))
  }
  if (props.isMobileDrawer) {
    emit('close-mobile')
  }
}
</script>

<template>
  <div class="flex flex-col h-full bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 select-none">
    <!-- Header -->
    <div class="flex items-center justify-between px-4 h-14 border-b border-gray-200 dark:border-gray-800 flex-shrink-0">
      <span v-if="!isCollapsed" class="font-bold text-base text-brand-600 truncate">Graylite ERP</span>
      <button
        v-if="!isMobileDrawer"
        @click="$emit('toggle-collapse')"
        class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        title="Toggle sidebar"
      >
        <PanelLeftClose v-if="!isCollapsed" class="w-5 h-5" />
        <PanelLeftOpen v-else class="w-5 h-5" />
      </button>
    </div>

    <!-- Search -->
    <div v-if="!isCollapsed" class="p-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
      <div class="relative">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Search menu..."
          class="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[36px]"
        />
      </div>
    </div>

    <!-- Scrollable Tree & Recents -->
    <div class="flex-1 overflow-y-auto p-3 space-y-4">
      <!-- Recents -->
      <div v-if="!isCollapsed && recentItems.length > 0 && !searchQuery" class="space-y-1">
        <div class="flex items-center gap-1.5 px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">
          <Clock class="w-3.5 h-3.5" />
          <span>Recent</span>
        </div>
        <div class="space-y-0.5">
          <router-link
            v-for="recent in recentItems"
            :key="recent.hdrId"
            :to="`/b/${recent.hdrId}`"
            @click="isMobileDrawer && $emit('close-mobile')"
            class="flex items-center px-3 py-1.5 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors truncate"
          >
            <span class="truncate">{{ recent.label }}</span>
          </router-link>
        </div>
      </div>

      <!-- Tree -->
      <div class="space-y-0.5">
        <div v-if="isLoading" class="p-3 text-sm text-gray-400">Loading menu...</div>
        <SidebarTreeNode
          v-for="node in filteredNodes"
          :key="node.key"
          :node="node"
          :expandedKeys="expandedKeys"
          :activeKey="null"
          @toggle="toggleFolder"
          @select="handleSelectScreen"
        />
      </div>
    </div>

    <!-- Footer -->
    <div v-if="!isCollapsed" class="p-3 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between flex-shrink-0">
      <button
        v-if="features.menuShowUnsupported"
        @click="showUnsupported = !showUnsupported"
        class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        :title="showUnsupported ? 'Hide unavailable' : 'Show unavailable'"
      >
        <Eye v-if="showUnsupported" class="w-4 h-4" />
        <EyeOff v-else class="w-4 h-4" />
      </button>
      <button
        @click="authStore.logout(); router.push('/login')"
        class="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
        title="Logout"
      >
        <LogOut class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
