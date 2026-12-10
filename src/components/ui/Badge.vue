<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  text: string
  color?: string | null
}>()

const badgeClass = computed(() => {
  const c = props.color?.toLowerCase()
  if (!c) return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200'
  switch (c) {
    case 'red':
      return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
    case 'blue':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
    case 'green':
      return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
    case 'orange':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300'
    case 'purple':
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'
    case 'teal':
      return 'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300'
    default:
      return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200'
  }
})

const inlineStyle = computed(() => {
  const c = props.color
  if (c && /^#([0-9a-f]{3}){1,2}$/i.test(c)) {
    return { color: c, borderColor: c }
  }
  return {}
})
</script>

<template>
  <span
    class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium"
    :class="badgeClass"
    :style="inlineStyle"
  >
    {{ text }}
  </span>
</template>
