<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useSidebarMenu } from '../../features/menu/useMenu'
import { useAuthStore } from '../../stores/auth'
import {
  filterSidebarTree,
  findBestSearchMatch,
  collectTreeKeys,
  type SidebarNode,
} from '../../features/menu/adapters'
import { getIconForKey } from '../../features/menu/icons'
import SidebarTreeNode from './SidebarTreeNode.vue'
import { features } from '../../config/features'
import {
  Search,
  Clock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Eye,
  EyeOff,
  ChevronDown,
  Shield,
  X,
} from '@lucide/vue'

interface RecentItem {
  hdrId: number
  label: string
}

const props = defineProps<{
  isCollapsed: boolean
  isMobileDrawer?: boolean
  isFullPage?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle-collapse'): void
  (e: 'expand-sidebar'): void
  (e: 'close-mobile'): void
}>()

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const userId = computed(() => String(authStore.user?.id ?? 'anon'))
const isAdmin = computed(
  () => authStore.user?.roles?.some((r) => r.toLowerCase() === 'admin') ?? false
)
const expandedStorageKey = computed(() => `sidebar.expanded.${userId.value}`)
const recentsStorageKey = computed(() => `sidebar.recents.${userId.value}`)

const showUnsupported = ref(features.menuShowUnsupported)
const { data: nodes, isLoading, error } = useSidebarMenu(showUnsupported)

const searchInput = ref('')
const debouncedQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)
const treeContainerRef = ref<HTMLElement | null>(null)
let searchTimer: ReturnType<typeof setTimeout> | null = null

const expandedKeys = ref<Set<string>>(new Set())
const preSearchExpanded = ref<Set<string> | null>(null)
const hasSavedExpanded = ref(false)
const recentItems = ref<RecentItem[]>([])
const recentsOpen = ref(false)
const focusedKey = ref<string | null>(null)

const isSearching = computed(() => debouncedQuery.value.trim().length > 0)

const treeIndex = computed(() => collectTreeKeys(nodes.value))

const validRecents = computed(() => {
  if (nodes.value.length === 0) return recentItems.value
  return recentItems.value.filter((r) => treeIndex.value.screensByHdrId.has(r.hdrId))
})

const displayedNodes = computed(() => {
  if (!isSearching.value) return nodes.value
  return filterSidebarTree(nodes.value, debouncedQuery.value)
})

// Flatten visible interactive rows for ARIA keyboard navigation
const visibleInteractiveNodes = computed<SidebarNode[]>(() => {
  const list: SidebarNode[] = []
  function walk(items: SidebarNode[]) {
    for (const item of items) {
      if (item.kind === 'separator') continue
      list.push(item)
      if (
        item.kind === 'folder' &&
        (isSearching.value || expandedKeys.value.has(item.key)) &&
        item.children.length > 0
      ) {
        walk(item.children)
      }
    }
  }
  walk(displayedNodes.value)
  return list
})

function loadUserState() {
  if (typeof localStorage === 'undefined') return

  const savedRecents = localStorage.getItem(recentsStorageKey.value)
  if (savedRecents) {
    try {
      const parsed = JSON.parse(savedRecents)
      recentItems.value = Array.isArray(parsed) ? parsed : []
    } catch {
      recentItems.value = []
    }
  } else {
    recentItems.value = []
  }

  const savedExpanded = localStorage.getItem(expandedStorageKey.value)
  if (savedExpanded) {
    try {
      const parsed = JSON.parse(savedExpanded)
      if (Array.isArray(parsed)) {
        expandedKeys.value = new Set(parsed)
        hasSavedExpanded.value = true
      }
    } catch {
      expandedKeys.value = new Set()
      hasSavedExpanded.value = false
    }
  } else {
    expandedKeys.value = new Set()
    hasSavedExpanded.value = false
  }
}

function saveExpanded() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(expandedStorageKey.value, JSON.stringify([...expandedKeys.value]))
  hasSavedExpanded.value = true
}

function saveRecents() {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(recentsStorageKey.value, JSON.stringify(recentItems.value))
}

function pruneStaleState() {
  if (nodes.value.length === 0) return
  const { folderKeys, screensByHdrId } = treeIndex.value

  const nextExpanded = new Set<string>()
  let expandedChanged = false
  for (const key of expandedKeys.value) {
    if (folderKeys.has(key)) {
      nextExpanded.add(key)
    } else {
      expandedChanged = true
    }
  }
  if (expandedChanged) {
    expandedKeys.value = nextExpanded
    if (hasSavedExpanded.value) saveExpanded()
  }

  const prunedRecents = recentItems.value.filter((r) => screensByHdrId.has(r.hdrId))
  if (prunedRecents.length !== recentItems.value.length) {
    recentItems.value = prunedRecents
    saveRecents()
  }
}

function expandActiveAncestors(scrollIntoView = true) {
  if (!route.path.startsWith('/b/')) return
  const hdrId = Number(route.path.split('/')[2])
  if (!Number.isFinite(hdrId)) return

  const activeNode = treeIndex.value.screensByHdrId.get(hdrId)
  if (!activeNode) return

  let changed = false
  for (const ancestorKey of activeNode.ancestors) {
    if (!expandedKeys.value.has(ancestorKey)) {
      expandedKeys.value.add(ancestorKey)
      changed = true
    }
  }
  if (changed) {
    expandedKeys.value = new Set(expandedKeys.value)
    saveExpanded()
  }

  focusedKey.value = activeNode.key

  if (scrollIntoView) {
    void nextTick(() => {
      const el = treeContainerRef.value?.querySelector(`[data-tree-key="${activeNode.key}"]`)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' })
      }
    })
  }
}

// Debounced search (150ms)
watch(searchInput, (val, oldVal) => {
  if (searchTimer) clearTimeout(searchTimer)
  const trimmed = val.trim()
  const wasEmpty = !oldVal || !oldVal.trim()

  if (trimmed && wasEmpty && !preSearchExpanded.value) {
    preSearchExpanded.value = new Set(expandedKeys.value)
  }

  if (!trimmed) {
    debouncedQuery.value = ''
    if (preSearchExpanded.value) {
      expandedKeys.value = new Set(preSearchExpanded.value)
      preSearchExpanded.value = null
    }
    return
  }

  searchTimer = setTimeout(() => {
    debouncedQuery.value = val
  }, 150)
})

watch(userId, () => {
  loadUserState()
  pruneStaleState()
  expandActiveAncestors(false)
}, { immediate: true })

watch(nodes, () => {
  pruneStaleState()
  expandActiveAncestors(true)
  if (!focusedKey.value && visibleInteractiveNodes.value[0]) {
    focusedKey.value = visibleInteractiveNodes.value[0].key
  }
})

watch(() => route.path, () => {
  recentsOpen.value = false
  expandActiveAncestors(true)
})

function handleGlobalKeydown(e: KeyboardEvent) {
  if (props.isCollapsed && !props.isMobileDrawer) return

  const target = e.target as HTMLElement | null
  const isTyping =
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    searchInputRef.value?.focus()
    return
  }

  if (e.key === '/' && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault()
    searchInputRef.value?.focus()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (searchTimer) clearTimeout(searchTimer)
})

function toggleFolder(key: string) {
  const next = new Set(expandedKeys.value)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  expandedKeys.value = next
  saveExpanded()
}

function recordRecent(hdrId: number, label: string) {
  const next = recentItems.value.filter((r) => r.hdrId !== hdrId)
  next.unshift({ hdrId, label })
  recentItems.value = next.slice(0, 8)
  saveRecents()
}

function handleSelectScreen(node: SidebarNode) {
  if (node.hdrId != null && node.label) {
    recordRecent(node.hdrId, node.label)
  }
  if (props.isMobileDrawer) {
    emit('close-mobile')
  }
}

function handleRecentClick(recent: RecentItem) {
  recordRecent(recent.hdrId, recent.label)
  recentsOpen.value = false
  if (props.isMobileDrawer) {
    emit('close-mobile')
  }
}

function clearSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchInput.value = ''
  debouncedQuery.value = ''
  if (preSearchExpanded.value) {
    expandedKeys.value = new Set(preSearchExpanded.value)
    preSearchExpanded.value = null
  }
}

function handleSearchKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    clearSearch()
    searchInputRef.value?.blur()
    return
  }

  if (e.key === 'Enter') {
    e.preventDefault()
    const filtered = filterSidebarTree(nodes.value, searchInput.value)
    const match = findBestSearchMatch(filtered, searchInput.value)
    if (match && match.to) {
      handleSelectScreen(match)
      void router.push(match.to)
      clearSearch()
    }
  }
}

function focusTreeItem(key: string) {
  focusedKey.value = key
  void nextTick(() => {
    const el = treeContainerRef.value?.querySelector(`[data-tree-key="${key}"]`) as HTMLElement | null
    el?.focus()
  })
}

function handleTreeKeydown(e: KeyboardEvent) {
  const visible = visibleInteractiveNodes.value
  if (visible.length === 0) return

  const currentIdx = Math.max(
    0,
    visible.findIndex((n) => n.key === focusedKey.value)
  )
  const current = visible[currentIdx]
  if (!current) return

  switch (e.key) {
    case 'ArrowDown': {
      e.preventDefault()
      const next = visible[Math.min(visible.length - 1, currentIdx + 1)]
      if (next) focusTreeItem(next.key)
      return
    }
    case 'ArrowUp': {
      e.preventDefault()
      const prev = visible[Math.max(0, currentIdx - 1)]
      if (prev) focusTreeItem(prev.key)
      return
    }
    case 'Home': {
      e.preventDefault()
      if (visible[0]) focusTreeItem(visible[0].key)
      return
    }
    case 'End': {
      e.preventDefault()
      const last = visible[visible.length - 1]
      if (last) focusTreeItem(last.key)
      return
    }
    case 'ArrowRight': {
      e.preventDefault()
      if (current.kind === 'folder') {
        if (!expandedKeys.value.has(current.key) && !isSearching.value) {
          toggleFolder(current.key)
        } else {
          const firstChild = current.children.find((c) => c.kind !== 'separator')
          if (firstChild) focusTreeItem(firstChild.key)
        }
      }
      return
    }
    case 'ArrowLeft': {
      e.preventDefault()
      if (current.kind === 'folder' && expandedKeys.value.has(current.key) && !isSearching.value) {
        toggleFolder(current.key)
      } else if (current.ancestors.length > 0) {
        const parentKey = current.ancestors[current.ancestors.length - 1]
        if (parentKey) focusTreeItem(parentKey)
      }
      return
    }
    case 'Enter':
    case ' ': {
      e.preventDefault()
      if (current.kind === 'folder') {
        toggleFolder(current.key)
      } else if (current.kind === 'screen' && !current.disabled && current.to) {
        handleSelectScreen(current)
        void router.push(current.to)
      }
      return
    }
    default: {
      // Single printable character type-ahead
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ch = e.key.toLowerCase()
        const ordered = [...visible.slice(currentIdx + 1), ...visible.slice(0, currentIdx + 1)]
        const found = ordered.find((n) => n.label.toLowerCase().startsWith(ch))
        if (found) {
          e.preventDefault()
          focusTreeItem(found.key)
        }
      }
    }
  }
}

function handleRailItemClick(node: SidebarNode) {
  if (node.kind === 'folder') {
    const next = new Set(expandedKeys.value)
    next.add(node.key)
    expandedKeys.value = next
    saveExpanded()
    emit('expand-sidebar')
  } else if (node.kind === 'screen' && !node.disabled && node.to) {
    handleSelectScreen(node)
    void router.push(node.to)
  }
}

async function handleLogout() {
  await authStore.logout()
  void router.push('/login')
}
</script>

<template>
  <div
    class="flex flex-col h-full bg-white dark:bg-gray-900 select-none"
    :class="isFullPage ? '' : 'border-r border-gray-200 dark:border-gray-800'"
  >
    <!-- Header -->
    <div
      v-if="!isFullPage"
      class="flex items-center justify-between px-3 h-14 border-b border-gray-200 dark:border-gray-800 flex-shrink-0"
    >
      <span
        v-if="!isCollapsed || isMobileDrawer"
        class="font-bold text-base text-brand-600 truncate pl-1"
      >
        Graylite ERP
      </span>
      <button
        v-if="!isMobileDrawer"
        @click="$emit('toggle-collapse')"
        class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center mx-auto lg:mx-0"
        :title="isCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'"
        :aria-label="isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      >
        <PanelLeftClose v-if="!isCollapsed" class="w-5 h-5" />
        <PanelLeftOpen v-else class="w-5 h-5" />
      </button>
    </div>

    <!-- Collapsed Desktop Icon Rail -->
    <div
      v-if="isCollapsed && !isMobileDrawer && !isFullPage"
      class="flex-1 overflow-y-auto py-3 px-2 flex flex-col items-center gap-2"
    >
      <button
        v-for="node in nodes.filter((n) => n.kind !== 'separator')"
        :key="node.key"
        @click="handleRailItemClick(node)"
        :title="node.label"
        :aria-label="node.label"
        class="w-11 h-11 rounded-xl flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-brand-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
      >
        <component
          :is="getIconForKey(node.iconKey, node.kind === 'folder' ? 'folder' : 'screen')"
          class="w-5 h-5"
        />
      </button>
    </div>

    <!-- Expanded / Mobile / Full-Page Content -->
    <template v-else>
      <!-- Search -->
      <div class="p-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
        <div class="relative">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            ref="searchInputRef"
            v-model="searchInput"
            @keydown="handleSearchKeydown"
            type="search"
            placeholder="Search menu... (Ctrl+K)"
            aria-label="Search menu"
            class="w-full pl-9 pr-8 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
          />
          <button
            v-if="searchInput"
            @click="clearSearch"
            type="button"
            aria-label="Clear search"
            class="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Scrollable Recents & Tree -->
      <div class="flex-1 overflow-y-auto p-3 space-y-4">
        <!-- Recents (hidden while searching) -->
        <div v-if="validRecents.length > 0 && !isSearching" class="space-y-1">
          <button
            type="button"
            @click="recentsOpen = !recentsOpen"
            class="w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase tracking-wider hover:text-gray-600 dark:hover:text-gray-300"
            :aria-expanded="recentsOpen"
          >
            <span class="flex items-center gap-1.5">
              <Clock class="w-3.5 h-3.5" />
              <span>Recent</span>
            </span>
            <ChevronDown
              class="w-3.5 h-3.5 transition-transform"
              :class="{ '-rotate-90': !recentsOpen }"
            />
          </button>
          <div v-if="recentsOpen" class="space-y-0.5">
            <router-link
              v-for="recent in validRecents"
              :key="recent.hdrId"
              :to="`/b/${recent.hdrId}`"
              @click="handleRecentClick(recent)"
              class="flex items-center px-3 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[40px]"
            >
              <span class="truncate">{{ recent.label }}</span>
            </router-link>
          </div>
        </div>

        <!-- Tree -->
        <div
          ref="treeContainerRef"
          role="tree"
          aria-label="Navigation menu"
          @keydown="handleTreeKeydown"
          class="space-y-0.5"
        >
          <div v-if="isLoading" class="p-3 text-sm text-gray-400">Loading menu...</div>
          <div v-else-if="error" class="p-3 text-sm text-red-500">Could not load menu.</div>
          <div
            v-else-if="displayedNodes.length === 0"
            class="p-4 text-center text-sm text-gray-500 dark:text-gray-400"
          >
            {{ isSearching ? 'No menu items match' : 'No screens available for your account' }}
          </div>
          <SidebarTreeNode
            v-else
            v-for="node in displayedNodes"
            :key="node.key"
            :node="node"
            :expandedKeys="expandedKeys"
            :focusedKey="focusedKey"
            :isSearching="isSearching"
            @toggle="toggleFolder"
            @select="handleSelectScreen"
            @focus-key="(k) => (focusedKey = k)"
          />
        </div>
      </div>

      <!-- Footer -->
      <div
        v-if="!isFullPage"
        class="p-3 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 flex-shrink-0 pb-safe"
      >
        <div class="min-w-0 flex-1 px-1">
          <p class="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
            {{ authStore.user?.name || authStore.user?.login || 'User' }}
          </p>
        </div>

        <div class="flex items-center gap-1">
          <router-link
            v-if="isAdmin"
            to="/admin"
            @click="isMobileDrawer && $emit('close-mobile')"
            class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-brand-600 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            title="Admin Diagnostics"
            aria-label="Admin Diagnostics"
          >
            <Shield class="w-4 h-4" />
          </router-link>
          <button
            v-if="features.menuShowUnsupported"
            type="button"
            @click="showUnsupported = !showUnsupported"
            class="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            :title="showUnsupported ? 'Hide unavailable screens' : 'Show unavailable screens'"
            :aria-label="showUnsupported ? 'Hide unavailable screens' : 'Show unavailable screens'"
          >
            <Eye v-if="showUnsupported" class="w-4 h-4" />
            <EyeOff v-else class="w-4 h-4" />
          </button>
          <button
            type="button"
            @click="handleLogout"
            class="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            title="Logout"
            aria-label="Logout"
          >
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
