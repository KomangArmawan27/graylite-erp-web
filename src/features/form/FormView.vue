<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getFormMeta, getNewFormRecord, getFormRecord, createFormRecord, updateFormRecord } from '../../api/endpoints/form'
import { adaptFormMeta, type AdaptedFormMeta } from '../../api/adapters/form'
import { adaptRecord } from '../../api/adapters/record'
import { evaluateExpression } from '../../lib/expr'
import { buildSavePayload } from '../../lib/payload'
import { useUiStore } from '../../stores/ui'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import Button from '../../components/ui/Button.vue'
import SafeHtml from '../../components/ui/SafeHtml.vue'
import PickerSheet from '../picker/PickerSheet.vue'
import GridEditor from '../grid/GridEditor.vue'
import { Save, AlertCircle } from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const uiStore = useUiStore()

const hdrId = Number(route.params.hdrId)
const isNew = route.params.recordId === 'new' || !route.params.recordId
const recordId = isNew ? null : Number(route.params.recordId)
const currentRecordId = ref<number | null>(recordId)

const loading = ref(true)
const saving = ref(false)
const error = ref<any>(null)
const meta = ref<AdaptedFormMeta | null>(null)

const header = ref<Record<string, any>>({})
const grids = ref<Record<string, { rows: Array<Record<string, any>>; deleted?: number[] }>>({})
const schemaVersion = ref('')

const activePickerField = ref<any | null>(null)
const isPickerOpen = ref(false)

onMounted(async () => {
  try {
    meta.value = adaptFormMeta(await getFormMeta(hdrId))
    const rawRecord = !isNew && recordId !== null ? await getFormRecord(hdrId, recordId) : await getNewFormRecord(hdrId)
    const record = adaptRecord(rawRecord, meta.value.idField)

    header.value = { ...record.header }
    grids.value = record.grids
    schemaVersion.value = record.schemaVersion

    recomputeForm()
  } catch (err) {
    console.error('Failed to load form:', err)
    error.value = err
  } finally {
    loading.value = false
  }
})

// Recompute formulas explicitly on user input
function handleInput() {
  recomputeForm()
}

function recomputeForm() {
  if (!meta.value) return

  // 1. Recompute grid row formulas
  if (meta.value.grids) {
    for (const [gridHdrId, gridMeta] of Object.entries(meta.value.grids)) {
      const gridState = grids.value[gridHdrId]
      if (gridState && gridState.rows) {
        gridState.rows.forEach((row) => {
          for (const col of gridMeta.columns) {
            if (col.expression) {
               row[col.name] = evaluateExpression(String(col.expression), { ...header.value, ...row })
            }
          }
        })
      }
    }
  }

  // 2. Compute variables
  const variablesCtx: Record<string, any> = { ...header.value }
  if (meta.value.variables) {
    for (const v of meta.value.variables) {
      if (v.kind === 'aggregate' && v.gridHdrId && v.column) {
        const gridState = grids.value[String(v.gridHdrId)]
        let sum = 0
        if (gridState && gridState.rows) {
          sum = gridState.rows.reduce((acc, row) => {
            const val = Number(row[v.column!] || 0)
            return acc + (isNaN(val) ? 0 : val)
          }, 0)
        }
        variablesCtx[v.name] = sum
        header.value[v.name] = sum
      }
    }
  }

  // 3. Compute form formula fields
  for (const tab of meta.value.tabs) {
    for (const field of tab.fields) {
      if (field.widget === 'formula' && field.expression) {
        const val = evaluateExpression(field.expression, variablesCtx)
        header.value[field.name!] = val
      }
    }
  }
}

function openPicker(field: any) {
  activePickerField.value = field
  isPickerOpen.value = true
}

function handlePick(selectedRow: Record<string, any>) {
  if (!activePickerField.value) return
  const updated = { ...header.value }
  for (const [k, v] of Object.entries(selectedRow)) {
    const targetKey = Object.keys(updated).find((uk) => uk.toLowerCase() === k.toLowerCase())
    if (targetKey !== undefined) {
      updated[targetKey] = v
    } else {
      updated[k] = v
    }
  }
  header.value = updated
}

async function handleSave() {
  if (!meta.value) return
  saving.value = true
  try {
    const payload = buildSavePayload(meta.value, header.value, grids.value)
    const idempotencyKey = crypto.randomUUID()
    
    let saved: any
    if (currentRecordId.value !== null) {
      saved = await updateFormRecord(hdrId, currentRecordId.value, payload as any, idempotencyKey)
    } else {
      saved = await createFormRecord(hdrId, payload as any, idempotencyKey)
      const newId = saved.header[meta.value.idField]
      if (newId) {
        currentRecordId.value = newId
        router.replace(`/f/${hdrId}/${newId}`)
      }
    }
    uiStore.showToast('Successfully saved record', 'success')
  } catch (err: any) {
    uiStore.showToast(err.message || 'Failed to save', 'error', err.requestId)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="max-w-4xl mx-auto p-4 sm:p-6 space-y-6 pb-24">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100">
          {{ meta?.caption || 'Form' }} {{ recordId ? `#${recordId}` : '(New)' }}
        </h2>
      </div>

      <Button
        v-if="meta?.canSave !== false"
        @click="handleSave"
        :loading="saving"
        variant="primary"
        class="gap-2"
      >
        <Save class="w-4 h-4" />
        <span>Save</span>
      </Button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="space-y-4">
      <Skeleton className="h-16 w-full rounded-xl" v-for="i in 4" :key="i" />
    </div>

    <!-- Error -->
    <ErrorState v-else-if="error" :error="error" />

    <!-- Form Tabs & Fields -->
    <div v-else class="space-y-6">
      <div v-for="tab in meta?.tabs" :key="tab.caption" class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-4">
        <h3 v-if="meta?.tabs.length && meta.tabs.length > 1" class="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">{{ tab.caption }}</h3>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <template v-for="(field, fIdx) in tab.fields" :key="field.name || fIdx">
            <div v-if="!field.hidden && (field.name || field.widget === 'grid')" :class="{ 'sm:col-span-2': field.widget === 'textarea' || field.widget === 'grid' }">
              <label class="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">{{ field.caption }}</label>

               <!-- Picker Field -->
                <div v-if="field.widget === 'picker'" class="flex gap-2">
                  <input
                    v-model="header[field.name]"
                    @input="handleInput"
                    type="text"
                    :readonly="Boolean(field.readonly)"
                    class="flex-1 px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 min-h-[44px]"
                  />
                  <Button @click="openPicker(field)" variant="secondary">Pick</Button>
                </div>

                <!-- Grid Field -->
                <GridEditor
                  v-else-if="field.widget === 'grid' && field.gridHdrId && meta?.grids?.[String(field.gridHdrId)] && grids[String(field.gridHdrId)]"
                  :gridMeta="meta.grids[String(field.gridHdrId)] as any"
                  v-model:rows="grids[String(field.gridHdrId)]!.rows"
                  v-model:deleted="grids[String(field.gridHdrId)]!.deleted"
                  @update:rows="handleInput"
                />

                <!-- Standard Field -->
                <input
                  v-else
                  v-model="header[field.name]"
                  @input="handleInput"
                  :type="field.type === 'integer' || field.type === 'number' || field.type === 'money' ? 'number' : field.type === 'date' ? 'date' : 'text'"
                  :readonly="Boolean(field.readonly || field.widget === 'formula')"
                  class="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-gray-100 min-h-[44px]"
               />
            </div>
          </template>
        </div>
      </div>
    </div>

    <PickerSheet
      v-if="activePickerField?.pickerHdrId"
      :isOpen="isPickerOpen"
      :pickerHdrId="activePickerField.pickerHdrId"
      @close="isPickerOpen = false"
      @select="handlePick"
    />
  </div>
</template>
