<script setup lang="ts">
import { onMounted } from 'vue'

onMounted(async () => {
  if (typeof window !== 'undefined' && import.meta.env.VITE_USE_MOCKS === 'true') {
    try {
      const { worker } = await import('./mocks/browser')
      await worker.start({ onUnhandledRequest: 'bypass' })
    } catch (e) {
      console.error('Failed to start MSW worker', e)
    }
  }
})
</script>

<template>
  <router-view />
</template>
