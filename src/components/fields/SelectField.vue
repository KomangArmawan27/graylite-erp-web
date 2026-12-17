<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getFieldOptions } from '../../api/endpoints/options'

const props = defineProps<{
  id: string
  hdrId: number
  fieldName: string
  modelValue: unknown
  disabled?: boolean
  hasError?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: unknown): void
}>()

const optionsQuery = useQuery({
  queryKey: computed(() => ['options', props.hdrId, props.fieldName]),
  enabled: computed(() => props.hdrId > 0 && Boolean(props.fieldName)),
  queryFn: () => getFieldOptions(props.hdrId, props.fieldName),
  staleTime: 5 * 60 * 1000,
})

const options = computed(() => optionsQuery.data.value ?? [])

function handleChange(event: Event) {
  const raw = (event.target as HTMLSelectElement).value
  const matched = options.value.find((o) => String(o.value ?? '') === raw)
  emit('update:modelValue', matched ? matched.value : raw)
}
</script>

<template>
  <select
    :id="id"
    :value="String(modelValue ?? '')"
    :disabled="disabled || optionsQuery.isLoading.value"
    @change="handleChange"
    class="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-brand-600"
    :class="[
      disabled ? 'bg-gray-100 dark:bg-gray-800/60 cursor-not-allowed' : 'bg-gray-50 dark:bg-gray-800',
      hasError ? 'border-red-500 focus:ring-red-500' : '',
    ]"
  >
    <option value="">{{ optionsQuery.isLoading.value ? 'Loading...' : 'Select...' }}</option>
    <option
      v-for="(opt, idx) in options"
      :key="`${String(opt.value)}-${idx}`"
      :value="String(opt.value ?? '')"
    >
      {{ opt.label }}
    </option>
  </select>
</template>
