<script setup lang="ts">
import { ref, watch } from 'vue'
import type { GridMeta } from '../../api/schemas/grid'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Button from '../../components/ui/Button.vue'
import PickerSheet from '../picker/PickerSheet.vue'

const props = defineProps<{
  isOpen: boolean
  gridMeta: GridMeta
  row: Record<string, any>
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', row: Record<string, any>): void
}>()

const localRow = ref<Record<string, any>>({})
const activePickerCol = ref<any | null>(null)
const isPickerOpen = ref(false)

watch(() => props.isOpen, (open) => {
  if (open) {
    localRow.value = { ...props.row }
  }
})

function openPicker(col: any) {
  activePickerCol.value = col
  isPickerOpen.value = true
}

function handlePick(selectedRow: Record<string, any>) {
  if (!activePickerCol.value) return
  // Copy by name
  const updated = { ...localRow.value }
  for (const [k, v] of Object.entries(selectedRow)) {
    const targetKey = Object.keys(updated).find((uk) => uk.toLowerCase() === k.toLowerCase())
    if (targetKey !== undefined) {
      updated[targetKey] = v
    } else {
      updated[k] = v
    }
  }
  localRow.value = updated
}

function save() {
  emit('save', localRow.value)
  emit('close')
}
</script>

<template>
  <BottomSheet :isOpen="isOpen" :title="gridMeta.caption || 'Edit Row'" @close="$emit('close')">
    <div class="space-y-4">
      <div v-for="col in gridMeta.columns" :key="col.name">
        <template v-if="!col.hidden && col.name !== gridMeta.rowKey">
          <label class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">{{ col.caption }}</label>
          
          <div v-if="col.pickerHdrId" class="flex gap-2">
            <input
              v-model="localRow[col.name]"
              type="text"
              :readonly="Boolean(col.readonly)"
              class="flex-1 px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 min-h-[40px]"
            />
            <Button @click="openPicker(col)" size="sm" variant="secondary">Pick</Button>
          </div>

          <input
            v-else
            v-model="localRow[col.name]"
            :type="col.type === 'integer' || col.type === 'number' || col.type === 'money' ? 'number' : 'text'"
            :readonly="Boolean(col.readonly || col.widget === 'formula')"
            class="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 min-h-[40px]"
          />
        </template>
      </div>

      <div class="flex justify-end gap-2 pt-4">
        <Button @click="$emit('close')" variant="secondary">Cancel</Button>
        <Button @click="save" variant="primary">Done</Button>
      </div>
    </div>

    <PickerSheet
      v-if="activePickerCol?.pickerHdrId"
      :isOpen="isPickerOpen"
      :pickerHdrId="activePickerCol.pickerHdrId"
      @close="isPickerOpen = false"
      @select="handlePick"
    />
  </BottomSheet>
</template>
