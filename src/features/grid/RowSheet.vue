<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { AdaptedColumn } from '../../api/adapters/browser'
import type { AdaptedGridMeta } from '../../api/adapters/form'
import { recomputeGridRow, applyPickToTarget } from '../form/useFormState'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Button from '../../components/ui/Button.vue'
import SelectField from '../../components/fields/SelectField.vue'
import PickerSheet from '../picker/PickerSheet.vue'

const COMBO_WIDGETS = new Set(['combobox', 'comboquery', 'xcomboquery'])

const props = defineProps<{
  isOpen: boolean
  gridMeta: AdaptedGridMeta
  row: Record<string, unknown>
  headerContext?: Record<string, unknown>
  readonly?: boolean
  rowErrors?: Record<string, string>
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', row: Record<string, unknown>): void
}>()

const localRow = ref<Record<string, unknown>>({})
const activePickerCol = ref<AdaptedColumn | null>(null)
const isPickerOpen = ref(false)

const visibleEditableColumns = computed(() =>
  props.gridMeta.visibleColumns.filter(
    (c) =>
      c.name !== props.gridMeta.rowKey &&
      c.name !== props.gridMeta.parentField &&
      c.name !== props.gridMeta.rowNumberField
  )
)

function recomputeLocalRow() {
  const { row } = recomputeGridRow(props.gridMeta, localRow.value, props.headerContext ?? {})
  localRow.value = row
}

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      localRow.value = { ...props.row }
      recomputeLocalRow()
    }
  },
  { immediate: true }
)

function isColReadonly(col: AdaptedColumn): boolean {
  if (props.readonly) return true
  if (col.widget === 'formula' || (col.expression && !col.pickerHdrId)) return true
  if (col.readonly) return true
  if (!col.update && !col.pickerHdrId) return true
  return false
}

function openPicker(col: AdaptedColumn) {
  if (props.readonly) return
  activePickerCol.value = col
  isPickerOpen.value = true
}

function handlePick(selectedRow: Record<string, unknown>) {
  if (!activePickerCol.value) return
  const allowedKeys = props.gridMeta.columns.map((c) => c.name)
  const { updated } = applyPickToTarget(localRow.value, selectedRow, allowedKeys)
  localRow.value = updated
  recomputeLocalRow()
}

function handleFieldChange() {
  recomputeLocalRow()
}

function save() {
  recomputeLocalRow()
  emit('save', { ...localRow.value })
  emit('close')
}
</script>

<template>
  <BottomSheet :isOpen="isOpen" :title="gridMeta.caption || 'Edit Row'" @close="$emit('close')">
    <div class="space-y-4">
      <div v-for="col in visibleEditableColumns" :key="col.name">
        <label
          :for="`row-col-${col.name}`"
          class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
        >
          {{ col.caption || col.name }}
        </label>

        <!-- Picker column -->
        <div v-if="col.pickerHdrId" class="flex gap-2">
          <input
            :id="`row-col-${col.name}`"
            v-model="localRow[col.name]"
            type="text"
            readonly
            class="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-800/60 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px]"
          />
          <Button
            v-if="!readonly"
            type="button"
            @click="openPicker(col)"
            size="sm"
            variant="secondary"
          >
            Pick
          </Button>
        </div>

        <!-- Boolean checkbox -->
        <label
          v-else-if="col.type === 'boolean'"
          class="inline-flex items-center gap-2 min-h-[44px] cursor-pointer"
        >
          <input
            :id="`row-col-${col.name}`"
            v-model="localRow[col.name]"
            type="checkbox"
            :disabled="isColReadonly(col)"
            @change="handleFieldChange"
            class="w-5 h-5 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
          />
          <span class="text-sm text-gray-700 dark:text-gray-300">{{ col.caption }}</span>
        </label>

        <!-- Combo / Select column -->
        <SelectField
          v-else-if="col.widget && COMBO_WIDGETS.has(col.widget)"
          :id="`row-col-${col.name}`"
          :hdrId="gridMeta.hdrId"
          :fieldName="col.name"
          :modelValue="localRow[col.name]"
          :disabled="isColReadonly(col)"
          :hasError="Boolean(rowErrors?.[col.name])"
          @update:modelValue="(v) => { localRow[col.name] = v; handleFieldChange() }"
        />

        <!-- Numeric / Money / Date / Text -->
        <input
          v-else
          :id="`row-col-${col.name}`"
          v-model="localRow[col.name]"
          @input="handleFieldChange"
          :type="col.type === 'date' ? 'date' : col.type === 'integer' || col.type === 'number' || col.type === 'money' ? 'number' : 'text'"
          :step="col.type === 'money' || col.type === 'number' ? 'any' : undefined"
          :inputmode="col.type === 'money' || col.type === 'number' ? 'decimal' : col.type === 'integer' ? 'numeric' : undefined"
          :readonly="isColReadonly(col)"
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-brand-600"
          :class="[
            isColReadonly(col) ? 'bg-gray-100 dark:bg-gray-800/60' : 'bg-gray-50 dark:bg-gray-800',
            rowErrors?.[col.name] ? 'border-red-500 focus:ring-red-500' : '',
          ]"
        />

        <p v-if="rowErrors?.[col.name]" class="mt-1 text-xs text-red-600 dark:text-red-400">
          {{ rowErrors[col.name] }}
        </p>
      </div>

      <div class="flex justify-end gap-2 pt-4 border-t border-gray-100 dark:border-gray-800">
        <Button type="button" @click="$emit('close')" variant="secondary">Cancel</Button>
        <Button v-if="!readonly" type="button" @click="save" variant="primary">Done</Button>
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
