<script setup lang="ts">
import { ref } from 'vue'
import type { GridMeta } from '../../api/schemas/grid'
import { toDisplay } from '../../api/adapters/value'
import Button from '../../components/ui/Button.vue'
import RowSheet from './RowSheet.vue'
import { Plus, Trash2, Edit2 } from '@lucide/vue'

const props = defineProps<{
  gridMeta: GridMeta
  rows: Array<Record<string, any>>
  deleted?: number[]
}>()

const emit = defineEmits<{
  (e: 'update:rows', rows: Array<Record<string, any>>): void
  (e: 'update:deleted', deleted: number[]): void
}>()

const isRowSheetOpen = ref(false)
const selectedRowIndex = ref<number | null>(null)

const activeRow = ref<Record<string, any>>({})

function addRow() {
  const newRow: Record<string, any> = {
    __cid: `new_${Math.random().toString(36).substr(2, 9)}`,
  }
  props.gridMeta.columns.forEach((col) => {
    newRow[col.name] = col.type === 'integer' || col.type === 'number' || col.type === 'money' ? '0' : ''
  })
  activeRow.value = newRow
  selectedRowIndex.value = null
  isRowSheetOpen.value = true
}

function editRow(row: Record<string, any>, index: number) {
  activeRow.value = { ...row }
  selectedRowIndex.value = index
  isRowSheetOpen.value = true
}

function saveRow(row: Record<string, any>) {
  const updatedRows = [...props.rows]
  if (selectedRowIndex.value !== null) {
    updatedRows[selectedRowIndex.value] = row
  } else {
    updatedRows.push(row)
  }
  emit('update:rows', updatedRows)
}

function removeRow(row: Record<string, any>, index: number) {
  const updatedRows = [...props.rows]
  updatedRows.splice(index, 1)
  emit('update:rows', updatedRows)

  if (row[props.gridMeta.rowKey]) {
    const deletedList = [...(props.deleted || []), row[props.gridMeta.rowKey]]
    emit('update:deleted', deletedList)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{{ gridMeta.caption }}</h4>
      <Button v-if="gridMeta.canAddRemove !== false" @click="addRow" size="sm" variant="secondary" class="gap-1">
        <Plus class="w-4 h-4" />
        <span>Add Row</span>
      </Button>
    </div>

    <div class="space-y-2">
      <div
        v-for="(row, index) in rows"
        :key="row.__cid || index"
        class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl"
      >
        <div @click="editRow(row, index)" class="flex-1 cursor-pointer truncate pr-2">
          <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
            {{ row[gridMeta.columns.find((c) => c.name.endsWith('_no') || c.name.endsWith('_code'))?.name || gridMeta.columns[0]?.name || ''] || `Row #${index + 1}` }}
          </p>
          <p class="text-xs text-gray-500">
            Qty: {{ row.trans_qty || '0' }} | Total: {{ toDisplay(row.trans_total, 'money', 2) }}
          </p>
        </div>

        <div class="flex items-center gap-1">
          <button @click="editRow(row, index)" class="p-2 text-gray-400 hover:text-brand-600 min-h-[44px] min-w-[44px] flex items-center justify-center">
            <Edit2 class="w-4 h-4" />
          </button>
          <button v-if="gridMeta.canAddRemove !== false" @click="removeRow(row, index)" class="p-2 text-gray-400 hover:text-red-600 min-h-[44px] min-w-[44px] flex items-center justify-center">
            <Trash2 class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <RowSheet
      :isOpen="isRowSheetOpen"
      :gridMeta="gridMeta"
      :row="activeRow"
      @close="isRowSheetOpen = false"
      @save="saveRow"
    />
  </div>
</template>
