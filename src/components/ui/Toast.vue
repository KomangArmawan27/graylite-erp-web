<script setup lang="ts">
import { useUiStore } from '../../stores/ui'
import { CheckCircle, AlertCircle, Info, X } from '@lucide/vue'

const uiStore = useUiStore()
</script>

<template>
  <div class="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
    <transition-group
      enter-active-class="transform transition duration-300 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transform transition duration-200 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="translate-y-2 opacity-0"
    >
      <div
        v-for="toast in uiStore.toasts"
        :key="toast.id"
        class="pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-lg border bg-white dark:bg-gray-900"
        :class="{
          'border-green-200 dark:border-green-900': toast.type === 'success',
          'border-red-200 dark:border-red-900': toast.type === 'error',
          'border-blue-200 dark:border-blue-900': toast.type === 'info',
        }"
      >
        <CheckCircle v-if="toast.type === 'success'" class="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
        <AlertCircle v-else-if="toast.type === 'error'" class="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
        <Info v-else class="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />

        <div class="flex-1 text-sm">
          <p class="text-gray-900 dark:text-gray-100 font-medium">{{ toast.message }}</p>
          <p v-if="toast.requestId" class="text-xs font-mono text-gray-500 mt-1">ID: {{ toast.requestId }}</p>
        </div>

        <button
          @click="uiStore.removeToast(toast.id)"
          class="text-gray-400 hover:text-gray-500 p-1 min-h-[32px] min-w-[32px] flex items-center justify-center"
          aria-label="Close"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </transition-group>
  </div>
</template>
