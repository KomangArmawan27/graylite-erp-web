<script setup lang="ts">
import { ref, computed } from 'vue'
import { AlertCircle, Copy, Check } from '@lucide/vue'
import { ApiError } from '../../api/errors'
import Button from './Button.vue'

const props = defineProps<{
  error: ApiError | Error | string
  onRetry?: () => void
}>()

const copied = ref(false)

const errorMessage = computed(() => {
  if (typeof props.error === 'string') return props.error
  if (props.error instanceof ApiError) return props.error.userMessage
  return props.error?.message || 'An error occurred'
})

const requestId = computed(() => {
  if (typeof props.error === 'object' && props.error !== null && 'requestId' in props.error) {
    return (props.error as ApiError).requestId
  }
  return undefined
})

function copyRequestId() {
  if (requestId.value) {
    void navigator.clipboard.writeText(requestId.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  }
}
</script>

<template>
  <div class="flex flex-col items-center justify-center p-8 text-center bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 my-4">
    <div class="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400 mb-4">
      <AlertCircle class="w-6 h-6" />
    </div>
    <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">Something went wrong</h3>
    <p class="text-sm text-gray-500 dark:text-gray-400 max-w-md mb-6">{{ errorMessage }}</p>

    <div v-if="requestId" class="flex items-center gap-2 mb-6 px-3 py-1.5 bg-gray-50 dark:bg-gray-800 rounded-lg text-xs font-mono text-gray-600 dark:text-gray-300">
      <span>Request ID: {{ requestId }}</span>
      <button @click="copyRequestId" class="p-1 hover:text-brand-600 transition-colors" title="Copy Request ID">
        <Check v-if="copied" class="w-3.5 h-3.5 text-green-600" />
        <Copy v-else class="w-3.5 h-3.5" />
      </button>
    </div>

    <Button v-if="onRetry" @click="onRetry" variant="primary">Retry</Button>
  </div>
</template>
