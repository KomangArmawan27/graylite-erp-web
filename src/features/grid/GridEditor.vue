<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { AdaptedColumn } from '../../api/adapters/browser'
import type { AdaptedGridMeta } from '../../api/adapters/form'
import { toDisplay, type Cell } from '../../api/adapters/value'
import { computeGridAggregateSum } from '../form/useFormState'
import Button from '../../components/ui/Button.vue'
import Dialog from '../../components/ui/Dialog.vue'
import RowSheet from './RowSheet.vue'
import { Plus, Trash2, Edit2 } from '@lucide/vue'

const props = defineProps<{
  gridMeta: AdaptedGridMeta
  rows: Array<Record<string, unknown>>
  deleted?: number[]
  headerContext?: Record<string, unknown>
  readonly?: boolean
  errors?: Record<string, string>
  focusRowIndex?: number | null
}>()

const emit = defineEmits<{
  (e: 'update:rows', rows: Array<Record<string, unknown>>): void
  (e: 'update:deleted', deleted: number[]): void
}>()

const isRowSheetOpen = ref(false)
const selectedRowIndex = ref<number | null>(null)
const activeRow = ref<Record<string, unknown>>({})

const pendingDeleteIndex = ref<number | null>(null)
const isDeleteDialogOpen = ref(false)

const canModifyRows = computed(() => !props.readonly && props.gridMeta.canAddRemove)

// Metadata-driven display columns (ZERO hardcoded field names!)
const displayColumns = computed(() =>
  props.gridMeta.visibleColumns.filter(
    (c) =>
      c.name !== props.gridMeta.rowKey &&
      c.name !== props.gridMeta.parentField &&
      c.name !== props.gridMeta.rowNumberField
  )
)

const cardTitleCol = computed<AdaptedColumn | null>(() => {
  const cols = displayColumns.value
  return (
    cols.find((c) => Boolean(c.pickerHdrId)) ??
    cols.find((c) => c.name.endsWith('_no') || c.name.endsWith('_code')) ??
    cols.find((c) => c.type === 'text') ??
    cols[0] ??
    null
  )
})

const cardSubtitleCol = computed<AdaptedColumn | null>(() => {
  const cols = displayColumns.value
  return (
    cols.find(
      (c) =>
        c.name !== cardTitleCol.value?.name &&
        (c.name.endsWith('_desc') || c.name.endsWith('_name'))
    ) ??
    cols.find((c) => c.name !== cardTitleCol.value?.name && c.type === 'text') ??
    null
  )
})

const cardMetricCols = computed<AdaptedColumn[]>(() =>
  displayColumns.value
    .filter(
      (c) =>
        c.name !== cardTitleCol.value?.name &&
        c.name !== cardSubtitleCol.value?.name &&
        (c.type === 'money' || c.type === 'number' || c.type === 'integer')
    )
    .slice(0, 3)
)

const gridTotals = computed(() => {
  const vars = props.gridMeta.variables ?? []
  const items: Array<{ name: string; label: string; formatted: string }> = []
  for (const v of vars) {
    if (v.kind === 'aggregate' && v.column && (!v.aggregate || v.aggregate === 'sum')) {
      const col = props.gridMeta.columns.find((c) => c.name === v.column)
      const sum = computeGridAggregateSum(props.rows, v.column)
      items.push({
        name: v.name,
        label: col?.caption || v.column,
        formatted: toDisplay(sum.toString(), col?.type ?? 'money', col?.scale ?? 2),
      })
    }
  }
  return items
})

// Auto-open RowSheet when FormView points to a specific failing grid row
watch(
  () => props.focusRowIndex,
  (idx) => {
    if (idx != null && idx >= 0 && idx < props.rows.length) {
      editRow(props.rows[idx]!, idx)
    }
  }
)

function getRowErrors(rowIndex: number): Record<string, string> {
  if (!props.errors) return {}
  const prefix = `grids.${props.gridMeta.hdrId}.rows[${rowIndex}].`
  const out: Record<string, string> = {}
  for (const [path, msg] of Object.entries(props.errors)) {
    if (path.startsWith(prefix)) {
      out[path.slice(prefix.length)] = msg
    }
  }
  return out
}

function hasRowError(rowIndex: number): boolean {
  return Object.keys(getRowErrors(rowIndex)).length > 0
}

const activeRowErrors = computed(() =>
  selectedRowIndex.value !== null ? getRowErrors(selectedRowIndex.value) : {}
)

function formatColValue(row: Record<string, unknown>, col: AdaptedColumn | null): string {
  if (!col) return ''
  return toDisplay(
    row[col.name] as Cell,
    col.type,
    col.scale ?? (col.type === 'money' || col.type === 'number' ? 2 : 0)
  )
}

function isNumericCol(col: AdaptedColumn): boolean {
  return col.type === 'money' || col.type === 'number' || col.type === 'integer'
}

function addRow() {
  if (!canModifyRows.value) return
  const newRow: Record<string, unknown> = {
    __cid:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `new_${crypto.randomUUID()}`
        : `new_${Math.random().toString(36).slice(2, 11)}`,
  }
  for (const col of props.gridMeta.columns) {
    if (col.name === props.gridMeta.rowKey) continue
    if (col.type === 'integer' || col.type === 'number' || col.type === 'money') {
      newRow[col.name] = '0'
    } else if (col.type === 'boolean') {
      newRow[col.name] = false
    } else {
      newRow[col.name] = ''
    }
  }
  activeRow.value = newRow
  selectedRowIndex.value = null
  isRowSheetOpen.value = true
}

function editRow(row: Record<string, unknown>, index: number) {
  activeRow.value = { ...row }
  selectedRowIndex.value = index
  isRowSheetOpen.value = true
}

function saveRow(row: Record<string, unknown>) {
  const updatedRows = [...props.rows]
  if (selectedRowIndex.value !== null) {
    updatedRows[selectedRowIndex.value] = row
  } else {
    updatedRows.push(row)
  }
  emit('update:rows', updatedRows)
}

function requestRemoveRow(index: number) {
  if (!canModifyRows.value) return
  pendingDeleteIndex.value = index
  isDeleteDialogOpen.value = true
}

function confirmRemoveRow() {
  const index = pendingDeleteIndex.value
  isDeleteDialogOpen.value = false
  pendingDeleteIndex.value = null
  if (index === null || index < 0 || index >= props.rows.length) return

  const row = props.rows[index]!
  const updatedRows = [...props.rows]
  updatedRows.splice(index, 1)
  emit('update:rows', updatedRows)

  const keyVal = row[props.gridMeta.rowKey]
  if (typeof keyVal === 'number') {
    const deletedList = [...(props.deleted ?? []), keyVal]
    emit('update:deleted', deletedList)
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h4 class="text-sm font-semibold text-gray-900 dark:text-gray-100">
        {{ gridMeta.caption }}
        <span class="text-xs font-normal text-gray-500 ml-1">({{ rows.length }})</span>
      </h4>
      <Button
        v-if="canModifyRows"
        type="button"
        @click="addRow"
        size="sm"
        variant="secondary"
        class="gap-1"
      >
        <Plus class="w-4 h-4" />
        <span>Add Row</span>
      </Button>
    </div>

    <div
      v-if="rows.length === 0"
      class="p-6 text-center text-sm text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/40 rounded-xl border border-dashed border-gray-200 dark:border-gray-700"
    >
      No rows added yet.
    </div>

    <template v-else>
      <!-- Desktop Table View -->
      <div class="hidden md:block border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-800 text-sm">
            <thead class="bg-gray-50 dark:bg-gray-800/70">
              <tr>
                <th class="px-3 py-2 text-left text-xs font-semibold text-gray-500 w-12">No</th>
                <th
                  v-for="col in displayColumns"
                  :key="col.name"
                  class="px-3 py-2 text-xs font-semibold text-gray-500"
                  :class="isNumericCol(col) ? 'text-right' : 'text-left'"
                >
                  {{ col.caption || col.name }}
                </th>
                <th class="px-3 py-2 text-right text-xs font-semibold text-gray-500 w-24">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-gray-800 bg-white dark:bg-gray-900">
              <tr
                v-for="(row, index) in rows"
                :key="String(row.__cid ?? index)"
                class="hover:bg-gray-50 dark:hover:bg-gray-800/40"
                :class="hasRowError(index) ? 'bg-red-50/60 dark:bg-red-900/20' : ''"
              >
                <td class="px-3 py-2 text-xs text-gray-500 tabular-nums">{{ index + 1 }}</td>
                <td
                  v-for="col in displayColumns"
                  :key="col.name"
                  class="px-3 py-2 whitespace-nowrap text-gray-900 dark:text-gray-100"
                  :class="isNumericCol(col) ? 'text-right tabular-nums' : 'text-left'"
                >
                  {{ formatColValue(row, col) }}
                </td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    @click="editRow(row, index)"
                    aria-label="Edit row"
                    class="p-1.5 text-gray-500 hover:text-brand-600 rounded"
                  >
                    <Edit2 class="w-4 h-4" />
                  </button>
                  <button
                    v-if="canModifyRows"
                    type="button"
                    @click="requestRemoveRow(index)"
                    aria-label="Remove row"
                    class="p-1.5 text-gray-500 hover:text-red-600 rounded ml-1"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mobile Compact Cards -->
      <div class="md:hidden space-y-2">
        <div
          v-for="(row, index) in rows"
          :key="String(row.__cid ?? index)"
          class="flex items-center justify-between gap-2 p-3 bg-gray-50 dark:bg-gray-800/50 border rounded-xl"
          :class="hasRowError(index) ? 'border-red-400 dark:border-red-600' : 'border-gray-200 dark:border-gray-700'"
        >
          <div @click="editRow(row, index)" class="flex-1 min-w-0 cursor-pointer">
            <div class="flex items-center gap-2">
              <span class="text-xs font-mono text-gray-400">#{{ index + 1 }}</span>
              <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                {{ formatColValue(row, cardTitleCol) || `Row #${index + 1}` }}
              </p>
            </div>
            <p
              v-if="cardSubtitleCol && formatColValue(row, cardSubtitleCol)"
              class="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5"
            >
              {{ formatColValue(row, cardSubtitleCol) }}
            </p>
            <div
              v-if="cardMetricCols.length > 0"
              class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-gray-300 mt-1 tabular-nums"
            >
              <span v-for="mCol in cardMetricCols" :key="mCol.name">
                {{ mCol.caption || mCol.name }}: <strong>{{ formatColValue(row, mCol) || '0' }}</strong>
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              @click="editRow(row, index)"
              aria-label="Edit row"
              class="p-2 text-gray-400 hover:text-brand-600 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Edit2 class="w-4 h-4" />
            </button>
            <button
              v-if="canModifyRows"
              type="button"
              @click="requestRemoveRow(index)"
              aria-label="Remove row"
              class="p-2 text-gray-400 hover:text-red-600 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- Grid Totals Footer (Decimal, labeled as estimate) -->
    <div
      v-if="gridTotals.length > 0 && rows.length > 0"
      class="flex flex-wrap items-center justify-end gap-4 px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-800 text-xs"
    >
      <div v-for="tot in gridTotals" :key="tot.name" class="tabular-nums">
        <span class="text-gray-500 dark:text-gray-400">{{ tot.label }} (Est.): </span>
        <strong class="text-sm text-gray-900 dark:text-gray-100">{{ tot.formatted }}</strong>
      </div>
    </div>

    <RowSheet
      :isOpen="isRowSheetOpen"
      :gridMeta="gridMeta"
      :row="activeRow"
      :headerContext="headerContext"
      :readonly="readonly"
      :rowErrors="activeRowErrors"
      @close="isRowSheetOpen = false"
      @save="saveRow"
    />

    <Dialog
      :isOpen="isDeleteDialogOpen"
      title="Remove row?"
      message="Are you sure you want to remove this row from the document?"
      confirmText="Remove"
      danger
      @confirm="confirmRemoveRow"
      @cancel="isDeleteDialogOpen = false; pendingDeleteIndex = null"
    />
  </div>
</template>
