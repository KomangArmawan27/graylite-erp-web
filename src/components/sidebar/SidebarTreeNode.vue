<script setup lang="ts">
import { computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import type { SidebarNode } from '../../features/menu/adapters'
import { getIconForKey } from '../../features/menu/icons'
import { ChevronRight } from '@lucide/vue'

const props = defineProps<{
  node: SidebarNode
  expandedKeys: Set<string>
  activeKey: string | null
}>()

const emit = defineEmits<{
  (e: 'toggle', key: string): void
  (e: 'select', node: SidebarNode): void
}>()

const router = useRouter()
const route = useRoute()

const isExpanded = computed(() => props.expandedKeys.has(props.node.key))
const isActive = computed(() => props.node.to === route.path || props.activeKey === props.node.key)
const IconComponent = computed(() => getIconForKey(props.node.iconKey, props.node.kind === 'folder' ? 'folder' : 'screen'))

function handleClick() {
  if (props.node.kind === 'folder') {
    emit('toggle', props.node.key)
  } else if (props.node.kind === 'screen' && !props.node.disabled && props.node.to) {
    emit('select', props.node.key as any)
    router.push(props.node.to)
  }
}
</script>

<template>
  <div class="select-none">
    <!-- Separator -->
    <div v-if="node.kind === 'separator'" role="separator" class="my-2 border-t border-gray-200 dark:border-gray-800" />

    <!-- Folder or Screen -->
    <div v-else>
      <div
        @click="handleClick"
        class="flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer min-h-[40px]"
        :class="[
          isActive
            ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300 font-semibold'
            : node.disabled
            ? 'opacity-50 cursor-not-allowed text-gray-400 dark:text-gray-600'
            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800',
        ]"
        :style="{ paddingLeft: `${node.depth * 12 + 12}px` }"
        :aria-current="isActive ? 'page' : undefined"
        :aria-expanded="node.kind === 'folder' ? isExpanded : undefined"
      >
        <div class="flex items-center gap-2.5 truncate">
          <component :is="IconComponent" class="w-4 h-4 flex-shrink-0 text-gray-500 dark:text-gray-400" />
          <span class="truncate">{{ node.label }}</span>
        </div>

        <div class="flex items-center gap-1.5 flex-shrink-0">
          <span v-if="node.disabled" class="text-[10px] px-1.5 py-0.5 bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded">Soon</span>
          <span v-if="node.shortcut" class="text-xs font-mono text-gray-400 dark:text-gray-500 hidden sm:inline">{{ node.shortcut }}</span>
          <ChevronRight
            v-if="node.kind === 'folder'"
            class="w-4 h-4 text-gray-400 transition-transform duration-200"
            :class="{ 'rotate-90': isExpanded }"
          />
        </div>
      </div>

      <!-- Children -->
      <div v-if="node.kind === 'folder' && isExpanded && node.children.length > 0" class="space-y-0.5 mt-0.5">
        <SidebarTreeNode
          v-for="child in node.children"
          :key="child.key"
          :node="child"
          :expandedKeys="expandedKeys"
          :activeKey="activeKey"
          @toggle="(k) => emit('toggle', k)"
          @select="(n) => emit('select', n)"
        />
      </div>
    </div>
  </div>
</template>
