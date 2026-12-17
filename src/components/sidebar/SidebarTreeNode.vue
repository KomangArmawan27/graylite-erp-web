<script setup lang="ts">
import { computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import type { SidebarNode } from '../../features/menu/adapters'
import { getIconForKey } from '../../features/menu/icons'
import { ChevronRight, FileText } from '@lucide/vue'

const props = defineProps<{
  node: SidebarNode
  expandedKeys: Set<string>
  focusedKey: string | null
  isSearching?: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle', key: string): void
  (e: 'select', node: SidebarNode): void
  (e: 'focus-key', key: string): void
}>()

const router = useRouter()
const route = useRoute()

const isExpanded = computed(
  () => props.isSearching === true || props.expandedKeys.has(props.node.key)
)

const isActive = computed(() => {
  if (props.node.kind !== 'screen' || !props.node.to) return false
  return route.path === props.node.to
})

const showIcon = computed(() => {
  if (props.node.kind === 'folder') return props.node.depth === 0
  return true
})

const IconComponent = computed(() => {
  if (props.node.kind === 'folder') {
    return getIconForKey(props.node.iconKey, 'folder')
  }
  return props.node.depth === 0
    ? getIconForKey(props.node.iconKey, 'screen')
    : FileText
})

const indentPx = computed(() => Math.min(props.node.depth, 4) * 12 + 12)

function handleClick() {
  emit('focus-key', props.node.key)
  if (props.node.kind === 'folder') {
    emit('toggle', props.node.key)
  } else if (props.node.kind === 'screen' && !props.node.disabled && props.node.to) {
    emit('select', props.node)
    void router.push(props.node.to)
  }
}
</script>

<template>
  <div class="select-none">
    <!-- Separator -->
    <div
      v-if="node.kind === 'separator'"
      role="separator"
      class="my-2 border-t border-gray-200 dark:border-gray-800"
    />

    <!-- Folder or Screen -->
    <div v-else>
      <div
        role="treeitem"
        :data-tree-key="node.key"
        :tabindex="focusedKey === node.key ? 0 : -1"
        :aria-current="isActive ? 'page' : undefined"
        :aria-expanded="node.kind === 'folder' ? isExpanded : undefined"
        :aria-disabled="node.disabled ? 'true' : undefined"
        :title="node.disabled && node.disabledReason ? node.disabledReason : node.label"
        @click="handleClick"
        @focus="emit('focus-key', node.key)"
        class="flex items-center justify-between pr-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        :class="[
          isActive
            ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300 font-semibold cursor-pointer'
            : node.disabled
              ? 'opacity-50 cursor-not-allowed text-gray-400 dark:text-gray-600'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer',
        ]"
        :style="{ paddingLeft: `${indentPx}px` }"
      >
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <ChevronRight
            v-if="node.kind === 'folder' && node.depth > 0"
            class="w-4 h-4 flex-shrink-0 text-gray-400 transition-transform duration-200"
            :class="{ 'rotate-90': isExpanded }"
          />
          <component
            :is="IconComponent"
            v-if="showIcon"
            class="w-4 h-4 flex-shrink-0"
            :class="isActive ? 'text-brand-600 dark:text-brand-300' : 'text-gray-500 dark:text-gray-400'"
          />
          <div class="min-w-0 flex-1">
            <div class="truncate">{{ node.label }}</div>
            <div
              v-if="node.kind === 'screen' && node.subtitle"
              class="text-xs font-normal text-gray-500 dark:text-gray-400 truncate"
            >
              {{ node.subtitle }}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 flex-shrink-0 ml-2">
          <span
            v-if="node.disabled"
            class="text-[10px] px-1.5 py-0.5 bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded"
          >
            Soon
          </span>
          <span
            v-if="node.shortcut"
            class="text-xs font-mono text-gray-400 dark:text-gray-500 hidden sm:inline"
          >
            {{ node.shortcut }}
          </span>
          <ChevronRight
            v-if="node.kind === 'folder' && node.depth === 0"
            class="w-4 h-4 text-gray-400 transition-transform duration-200"
            :class="{ 'rotate-90': isExpanded }"
          />
        </div>
      </div>

      <!-- Children (mounted only while expanded) -->
      <div
        v-if="node.kind === 'folder' && isExpanded && node.children.length > 0"
        role="group"
        class="space-y-0.5 mt-0.5"
      >
        <SidebarTreeNode
          v-for="child in node.children"
          :key="child.key"
          :node="child"
          :expandedKeys="expandedKeys"
          :focusedKey="focusedKey"
          :isSearching="isSearching"
          @toggle="(k) => emit('toggle', k)"
          @select="(n) => emit('select', n)"
          @focus-key="(k) => emit('focus-key', k)"
        />
      </div>
    </div>
  </div>
</template>
