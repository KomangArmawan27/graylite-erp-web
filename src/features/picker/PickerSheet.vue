<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { getPickerMeta, getPickerRows } from '../../api/endpoints/picker'
import type { PickerMeta } from '../../api/schemas/picker'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Skeleton from '../../components/ui/Skeleton.vue'
import { Search } from '@lucide/vue'

const props = defineProps<{
  isOpen: boolean
  pickerHdrId: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', row: Record<string, any>): void
}>()

const loading = ref(true)
const meta = ref<PickerMeta | null>(null)
const rows = ref<Array<Record<string, any>>>([])
const searchQuery = ref('')

onMounted(async () => {
  await loadPicker()
})

watch(() => props.pickerHdrId, async () => {
  await loadPicker()
})

async function loadPicker() {
  if (!props.pickerHdrId) return
  loading.value = true
  try {
    meta.value = await getPickerMeta(props.pickerHdrId)
    await fetchRows()
  } catch (err) {
    console.error('Failed to load picker meta', err)
  } finally {
    loading.value = false
  }
}

async function fetchRows() {
  if (!props.pickerHdrId) return
  try {
    const res = await getPickerRows(props.pickerHdrId, { q: searchQuery.value || undefined })
    rows.value = res.items
  } catch (err) {
    console.error('Failed to load picker rows', err)
  }
}

function selectRow(row: Record<string, any>) {
  emit('select', row)
  emit('close')
}
</script>

<template>
  <BottomSheet :isOpen="isOpen" :title="meta?.caption || 'Select Item'" @close="$emit('close')">
    <div class="space-y-4">
      <div class="relative">
        <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          v-model="searchQuery"
          @input="fetchRows"
          type="search"
          placeholder="Search..."
          class="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600 min-h-[44px]"
        />
      </div>

      <div v-if="loading" class="space-y-2">
        <Skeleton className="h-12 w-full rounded-lg" v-for="i in 4" :key="i" />
      </div>

      <div v-else-if="rows.length === 0" class="text-center py-8 text-sm text-gray-500">
        No items found.
      </div>

      <div v-else class="divide-y divide-gray-100 dark:divide-gray-800 max-h-[60vh] overflow-y-auto">
        <div
          v-for="(row, idx) in rows"
          :key="idx"
          @click="selectRow(row)"
          class="py-3 px-2 hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded-lg cursor-pointer transition-colors"
        >
          <div class="text-sm font-medium text-gray-900 dark:text-gray-100">
            {{ row[meta?.columns.find((c) => c.name.endsWith('_no') || c.name.endsWith('_code'))?.name || meta?.columns[0]?.name || ''] }}
          </div>
          <div class="text-xs text-gray-500">
            {{ row[meta?.columns.find((c) => c.name.endsWith('_desc') || c.name.endsWith('_name'))?.name || ''] }}
          </div>
        </div>
      </div>
    </div>
  </BottomSheet>
</template>
