<script setup lang="ts">
import { FolderOpen } from '@lucide/vue'
import Button from './Button.vue'

defineProps<{
  title?: string
  message: string
  actionLabel?: string
  onAction?: () => void
}>()
</script>

<template>
  <div class="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 my-4">
    <div class="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-gray-400 dark:text-gray-500 mb-4">
      <FolderOpen class="w-6 h-6" />
    </div>
    <h3 v-if="title" class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">{{ title }}</h3>
    <p class="text-sm text-gray-500 dark:text-gray-400 max-w-md mb-6">{{ message }}</p>
    <Button v-if="actionLabel && onAction" @click="onAction" variant="primary">{{ actionLabel }}</Button>
    <slot />
  </div>
</template>
