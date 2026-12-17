<script setup lang="ts">
import { computed } from 'vue'
import { sanitize } from '../../lib/html'

const props = defineProps<{
  html: string
}>()

const cleanHtml = computed(() => sanitize(props.html))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -->
  <span v-html="cleanHtml" />
</template>
