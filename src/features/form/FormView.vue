<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useQueryClient } from '@tanstack/vue-query'
import {
  getFormMeta,
  getNewFormRecord,
  getFormRecord,
  createFormRecord,
  updateFormRecord,
} from '../../api/endpoints/form'
import { deleteFormRecord } from '../../api/endpoints/delete'
import { adaptFormMeta, type AdaptedFormMeta, type AdaptedField } from '../../api/adapters/form'
import { adaptRecord, type AdaptedGridState } from '../../api/adapters/record'
import { toDisplay, type Cell } from '../../api/adapters/value'
import { ApiError } from '../../api/errors'
import { buildSavePayload } from '../../lib/payload'
import {
  recomputeFormValues,
  applyPickToTarget,
  parseValidationErrors,
  createIdempotencyTracker,
} from './useFormState'
import { features } from '../../config/features'
import { useUiStore } from '../../stores/ui'
import { useAuthStore } from '../../stores/auth'
import { saveDraft, loadDraft, deleteDraft, type FormDraft } from '../../lib/drafts'
import { useKeyboardInset } from '../../composables/useKeyboardInset'
import Skeleton from '../../components/ui/Skeleton.vue'
import ErrorState from '../../components/ui/ErrorState.vue'
import Button from '../../components/ui/Button.vue'
import SafeHtml from '../../components/ui/SafeHtml.vue'
import Dialog from '../../components/ui/Dialog.vue'
import SelectField from '../../components/fields/SelectField.vue'
import PickerSheet from '../picker/PickerSheet.vue'
import GridEditor from '../grid/GridEditor.vue'
import CommandBar from '../commands/CommandBar.vue'
import FlowBanner from '../flow/FlowBanner.vue'
import { Save, Info, AlertTriangle, X, RotateCcw, Trash2 } from '@lucide/vue'

const COMBO_WIDGETS = new Set(['combobox', 'comboquery', 'xcomboquery'])

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const uiStore = useUiStore()
const authStore = useAuthStore()
const { insetPx: keyboardInsetPx } = useKeyboardInset()
const idempotency = createIdempotencyTracker()

const deleteDialogOpen = ref(false)
const deletingRecord = ref(false)

const userId = computed(() => String(authStore.user?.id ?? 'anon'))
const availableDraft = ref<FormDraft | null>(null)
let draftSaveTimer: ReturnType<typeof setTimeout> | null = null

const hdrId = computed(() => Number(route.params.hdrId))
const routeRecordId = computed(() => {
  const raw = route.params.recordId
  if (!raw || raw === 'new') return null
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
})

const currentRecordId = ref<number | null>(routeRecordId.value)
const loading = ref(true)
const saving = ref(false)
const error = ref<ApiError | Error | null>(null)
const meta = ref<AdaptedFormMeta | null>(null)

const originalSnapshot = ref('')
const header = ref<Record<string, unknown>>({})
const grids = ref<Record<string, AdaptedGridState>>({})
const schemaVersion = ref('')
const fieldErrors = ref<Record<string, string>>({})
const unsupportedFields = ref<Set<string>>(new Set())
const staleReviewBanner = ref(false)

const activeTabIndex = ref(0)
const activePickerField = ref<AdaptedField | null>(null)
const lastPickerCopiedKeys = ref<Record<string, string[]>>({})
const isPickerOpen = ref(false)
const focusGridRow = ref<{ gridHdrId: string; rowIndex: number } | null>(null)

const ruleDialogOpen = ref(false)
const ruleDialogTitle = ref('')
const ruleDialogMessage = ref('')

const leaveDialogOpen = ref(false)
let pendingLeaveResolve: ((allow: boolean) => void) | null = null

const flowCanEdit = ref<boolean | null>(null)
const flowLockMessage = ref<string | null>(null)
const flowRefreshNonce = ref(0)

const isFlowLocked = computed(() => {
  if (features.flow && flowCanEdit.value !== null) {
    return !flowCanEdit.value
  }
  if (currentRecordId.value === null) return false
  const seq = header.value.docflow_seq
  return seq !== undefined && seq !== null && Number(seq) !== 0
})

const lockBannerText = computed(
  () => flowLockMessage.value || 'This document can no longer be edited.'
)

const isReadOnlyForm = computed(() => {
  if (!meta.value) return true
  if (meta.value.canSave === false) return true
  if (isFlowLocked.value) return true
  return false
})

const canDeleteRecord = computed(() => {
  if (currentRecordId.value === null) return false
  if (isReadOnlyForm.value) return false
  if (route.query.canRemove === '0') return false
  return true
})

const dirty = computed(() => {
  if (!originalSnapshot.value) return false
  return serializeSnapshot(header.value, grids.value) !== originalSnapshot.value
})

const pageTitle = computed(() => {
  const m = meta.value
  if (!m) return 'Form'
  const titleParts = (m.titleFields ?? [])
    .map((f) => String(header.value[f] ?? '').trim())
    .filter(Boolean)
  if (titleParts.length > 0) {
    return `${m.caption} · ${titleParts.join(' ')}`
  }
  return currentRecordId.value !== null
    ? `${m.caption} · Entry #${currentRecordId.value}`
    : `${m.caption} · New entry`
})

function serializeSnapshot(
  h: Record<string, unknown>,
  g: Record<string, AdaptedGridState>
): string {
  return JSON.stringify({ h, g })
}

function recompute() {
  if (!meta.value) return
  const { unsupportedFields: unsup } = recomputeFormValues(meta.value, header.value, grids.value)
  unsupportedFields.value = unsup
}

function applyServerRecord(
  adaptedMeta: AdaptedFormMeta,
  rawRecord: Parameters<typeof adaptRecord>[0],
  runRecompute: boolean
) {
  const adapted = adaptRecord(rawRecord, adaptedMeta.grids)
  header.value = { ...adapted.header }
  grids.value = adapted.grids
  schemaVersion.value = adapted.schemaVersion
  if (runRecompute) {
    recompute()
  }
  originalSnapshot.value = serializeSnapshot(header.value, grids.value)
  fieldErrors.value = {}
}

async function loadForm() {
  loading.value = true
  error.value = null
  staleReviewBanner.value = false
  flowCanEdit.value = null
  flowLockMessage.value = null
  activeTabIndex.value = 0
  currentRecordId.value = routeRecordId.value
  idempotency.reset()

  try {
    const adaptedMeta = adaptFormMeta(await getFormMeta(hdrId.value))
    meta.value = adaptedMeta

    const rawRecord =
      currentRecordId.value !== null
        ? await getFormRecord(hdrId.value, currentRecordId.value)
        : await getNewFormRecord(hdrId.value)

    applyServerRecord(adaptedMeta, rawRecord, true)

    // Check for an unsaved local draft matching this schemaVersion
    const draft = await loadDraft(userId.value, hdrId.value, currentRecordId.value)
    if (draft) {
      if (draft.schemaVersion === adaptedMeta.schemaVersion) {
        availableDraft.value = draft
      } else {
        await deleteDraft(userId.value, hdrId.value, currentRecordId.value)
        availableDraft.value = null
      }
    } else {
      availableDraft.value = null
    }
  } catch (err: unknown) {
    error.value = err instanceof Error ? err : new Error('Failed to load form')
  } finally {
    loading.value = false
  }
}

watch([hdrId, routeRecordId], () => {
  // Avoid redundant reload when router.replace transitions newly-created record to its own ID
  if (
    meta.value &&
    meta.value.hdrId === hdrId.value &&
    routeRecordId.value !== null &&
    currentRecordId.value === routeRecordId.value &&
    !loading.value
  ) {
    return
  }
  void loadForm()
}, { immediate: true })

onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  leaveDialogOpen.value = true
  return new Promise<boolean>((resolve) => {
    pendingLeaveResolve = resolve
  })
})

function confirmLeave() {
  leaveDialogOpen.value = false
  originalSnapshot.value = ''
  pendingLeaveResolve?.(true)
  pendingLeaveResolve = null
}

function cancelLeave() {
  leaveDialogOpen.value = false
  pendingLeaveResolve?.(false)
  pendingLeaveResolve = null
}

function scheduleDraftAutosave() {
  if (draftSaveTimer) clearTimeout(draftSaveTimer)
  if (!meta.value || isReadOnlyForm.value || !dirty.value) return
  draftSaveTimer = setTimeout(() => {
    if (!meta.value || isReadOnlyForm.value || !dirty.value) return
    void saveDraft({
      userId: userId.value,
      hdrId: hdrId.value,
      recordId: currentRecordId.value,
      schemaVersion: schemaVersion.value || meta.value.schemaVersion,
      header: header.value,
      grids: grids.value,
    })
  }, 2500)
}

function restoreDraft() {
  const draft = availableDraft.value
  if (!draft || !meta.value) return
  header.value = { ...draft.header }
  grids.value = draft.grids
  availableDraft.value = null
  recompute()
  uiStore.showToast('Draft restored', 'info')
}

async function discardDraft() {
  availableDraft.value = null
  await deleteDraft(userId.value, hdrId.value, currentRecordId.value)
}

onUnmounted(() => {
  if (draftSaveTimer) clearTimeout(draftSaveTimer)
})

function handleInput(fieldName?: string) {
  if (fieldName) {
    delete fieldErrors.value[`header.${fieldName}`]
  }
  recompute()
  scheduleDraftAutosave()
}

function handleGridRowsUpdate(gridHdrId: string, rows: Array<Record<string, unknown>>) {
  if (!grids.value[gridHdrId]) {
    grids.value[gridHdrId] = { rows: [], deleted: [] }
  }
  grids.value[gridHdrId]!.rows = rows
  recompute()
  scheduleDraftAutosave()
}

function handleGridDeletedUpdate(gridHdrId: string, deleted: number[]) {
  if (!grids.value[gridHdrId]) {
    grids.value[gridHdrId] = { rows: [], deleted: [] }
  }
  grids.value[gridHdrId]!.deleted = deleted
  scheduleDraftAutosave()
}

function openPicker(field: AdaptedField) {
  if (isReadOnlyForm.value || field.readonly) return
  activePickerField.value = field
  isPickerOpen.value = true
}

function handlePick(selectedRow: Record<string, unknown>) {
  if (!activePickerField.value || !meta.value) return
  const allowedKeys = Array.from(meta.value.fieldMap.values()).map((f) => f.name)
  const { updated, copiedKeys } = applyPickToTarget(header.value, selectedRow, allowedKeys)
  header.value = updated
  lastPickerCopiedKeys.value[activePickerField.value.name] = copiedKeys
  delete fieldErrors.value[`header.${activePickerField.value.name}`]
  recompute()
  scheduleDraftAutosave()
}

function clearPicker(field: AdaptedField) {
  if (isReadOnlyForm.value || field.readonly) return
  const keys = lastPickerCopiedKeys.value[field.name] ?? [field.name]
  const updated = { ...header.value }
  for (const k of keys) {
    updated[k] = ''
  }
  header.value = updated
  recompute()
  scheduleDraftAutosave()
}

function isFieldReadonly(field: AdaptedField): boolean {
  if (isReadOnlyForm.value) return true
  if (field.readonly) return true
  if (field.widget === 'formula' || (field.expression && !field.pickerHdrId)) return true
  return false
}

function isUnsupportedField(field: AdaptedField): boolean {
  return unsupportedFields.value.has(`header.${field.name}`)
}

function formatFormulaDisplay(field: AdaptedField): string {
  const val = header.value[field.name] as Cell
  return toDisplay(val, field.type, field.scale ?? (field.type === 'money' || field.type === 'number' ? 2 : 0))
}

async function handleSchemaStale() {
  try {
    const freshMeta = adaptFormMeta(await getFormMeta(hdrId.value))
    const preservedHeader: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(header.value)) {
      if (freshMeta.fieldMap.has(k.toLowerCase())) {
        preservedHeader[k] = v
      }
    }
    meta.value = freshMeta
    header.value = preservedHeader
    schemaVersion.value = freshMeta.schemaVersion
    staleReviewBanner.value = true
    idempotency.reset()
    uiStore.showToast(
      'Form configuration changed. Your edits were kept — please review before saving again.',
      'info'
    )
  } catch (reloadErr: unknown) {
    const msg = reloadErr instanceof Error ? reloadErr.message : 'Failed to reload form configuration'
    uiStore.showToast(msg, 'error')
  }
}

async function executeSaveRequest(
  payload: ReturnType<typeof buildSavePayload>,
  idempotencyKey: string,
  allowInProgressRetry = true
) {
  try {
    if (currentRecordId.value !== null) {
      return await updateFormRecord(hdrId.value, currentRecordId.value, payload, idempotencyKey)
    }
    return await createFormRecord(hdrId.value, payload, idempotencyKey)
  } catch (err: unknown) {
    if (err instanceof ApiError && err.isInProgress && allowInProgressRetry) {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      return executeSaveRequest(payload, idempotencyKey, false)
    }
    throw err
  }
}

async function handleSave(): Promise<boolean> {
  if (!meta.value || isReadOnlyForm.value || saving.value) return false
  saving.value = true
  fieldErrors.value = {}
  focusGridRow.value = null
  staleReviewBanner.value = false

  // Recompute one final time before building payload
  recompute()

  const payload = buildSavePayload(
    { ...meta.value, schemaVersion: schemaVersion.value || meta.value.schemaVersion },
    header.value,
    grids.value
  )
  const key = idempotency.getKeyForPayload(payload)

  try {
    const saved = await executeSaveRequest(payload, key)
    const wasNew = currentRecordId.value === null
    const savedId = saved.header[meta.value.idField]

    // Golden Rule #7: Server is the source of truth after save — replace local state completely
    const prevRecordId = currentRecordId.value
    applyServerRecord(meta.value, saved, false)
    idempotency.reset()
    availableDraft.value = null
    if (draftSaveTimer) clearTimeout(draftSaveTimer)
    await deleteDraft(userId.value, hdrId.value, prevRecordId)

    const numericSavedId =
      savedId !== null && savedId !== undefined && savedId !== '' ? Number(savedId) : NaN
    if (wasNew && Number.isFinite(numericSavedId)) {
      currentRecordId.value = numericSavedId
      await deleteDraft(userId.value, hdrId.value, numericSavedId)
      await router.replace(`/f/${hdrId.value}/${numericSavedId}`)
    }

    flowRefreshNonce.value++
    uiStore.showToast('Saved', 'success')
    return true
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      if (err.code === 'validation_failed') {
        const parsed = parseValidationErrors(err.details)
        fieldErrors.value = parsed.fieldErrors
        const count = Object.keys(parsed.fieldErrors).length + parsed.unmapped.length
        uiStore.showToast(
          count > 0 ? `${count} field${count === 1 ? '' : 's'} need attention` : err.userMessage,
          'error',
          err.requestId
        )
        if (parsed.firstGridError) {
          focusGridRow.value = {
            gridHdrId: parsed.firstGridError.gridHdrId,
            rowIndex: parsed.firstGridError.rowIndex,
          }
        }
        if (parsed.unmapped.length > 0) {
          const reqNote = err.requestId ? `\n(Request ID: ${err.requestId})` : ''
          ruleDialogTitle.value = 'Validation error'
          ruleDialogMessage.value = `${parsed.unmapped.join('\n')}${reqNote}`
          ruleDialogOpen.value = true
        } else if (
          err.details.some((d) => d.code === 'unknown_field' || d.code === 'unknown_grid')
        ) {
          const reqNote = err.requestId ? ` (Request ID: ${err.requestId})` : ''
          ruleDialogTitle.value = 'Configuration mismatch'
          ruleDialogMessage.value = `${err.userMessage}${reqNote}`
          ruleDialogOpen.value = true
        }
      } else if (err.code === 'schema_stale') {
        await handleSchemaStale()
      } else if (err.code === 'rule_violation') {
        ruleDialogTitle.value = 'Cannot save document'
        ruleDialogMessage.value = err.userMessage
        ruleDialogOpen.value = true
      } else {
        uiStore.showToast(err.userMessage, 'error', err.requestId)
      }
    } else {
      uiStore.showToast(
        err instanceof Error ? err.message : 'Could not save. Check your connection.',
        'error'
      )
    }
    return false
  } finally {
    saving.value = false
  }
}

function handleFlowEditability(payload: { canEdit: boolean; lockMessage: string | null }) {
  flowCanEdit.value = payload.canEdit
  flowLockMessage.value = payload.lockMessage
}

function handleFlowRecordReplaced(record: Parameters<typeof adaptRecord>[0]) {
  if (!meta.value) return
  applyServerRecord(meta.value, record, false)
}

async function confirmDeleteRecord() {
  if (currentRecordId.value === null || deletingRecord.value) return
  deletingRecord.value = true
  const recId = currentRecordId.value

  try {
    await deleteFormRecord(hdrId.value, recId)
    deleteDialogOpen.value = false
    if (draftSaveTimer) clearTimeout(draftSaveTimer)
    await deleteDraft(userId.value, hdrId.value, recId)
    queryClient.removeQueries({ queryKey: ['flow', hdrId.value, recId] })
    await queryClient.invalidateQueries({ queryKey: ['rows'] })

    // Clear dirty snapshot so route leave guard does not prompt
    originalSnapshot.value = ''
    uiStore.showToast('Record deleted', 'success')

    const fromBrowser = typeof route.query.fromBrowser === 'string' ? route.query.fromBrowser : null
    if (fromBrowser && /^\d+$/.test(fromBrowser)) {
      await router.replace(`/b/${fromBrowser}`)
    } else {
      router.back()
    }
  } catch (err: unknown) {
    deleteDialogOpen.value = false
    if (err instanceof ApiError) {
      if (err.isWritesDisabled) {
        uiStore.showToast('Deleting is turned off on this server.', 'error', err.requestId)
      } else if (err.isRoleNotAllowed || err.code === 'forbidden') {
        uiStore.showToast('You do not have permission to delete this record.', 'error', err.requestId)
      } else if (err.code === 'conflict' || err.status === 409) {
        uiStore.showToast(
          'This document is locked or referenced by another record and cannot be deleted.',
          'error',
          err.requestId
        )
        flowRefreshNonce.value++
      } else if (err.code === 'not_found' || err.status === 404) {
        uiStore.showToast('Record was already deleted.', 'info', err.requestId)
        await queryClient.invalidateQueries({ queryKey: ['rows'] })
      } else {
        uiStore.showToast(err.userMessage, 'error', err.requestId)
      }
    } else {
      uiStore.showToast('Failed to delete record.', 'error')
    }
  } finally {
    deletingRecord.value = false
  }
}

const visibleTabs = computed(() => meta.value?.tabs ?? [])
const currentTab = computed(() => visibleTabs.value[activeTabIndex.value] ?? visibleTabs.value[0] ?? null)
</script>

<template>
  <div class="max-w-4xl mx-auto p-4 sm:p-6 space-y-5 pb-28">
    <!-- Header -->
    <div class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-xl font-bold text-gray-900 dark:text-gray-100 truncate">
          {{ pageTitle }}
        </h2>
        <p v-if="dirty" class="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
          Unsaved changes
        </p>
      </div>

      <div class="flex items-center gap-2 flex-shrink-0">
        <CommandBar
          v-if="meta"
          :hdrId="hdrId"
          :commands="meta.commands"
          mode="form"
          :variables="meta.variables"
          :header="header"
          :recordId="currentRecordId"
          :dirty="dirty"
          :onSave="handleSave"
          @refresh="loadForm"
          @command-completed="flowRefreshNonce++"
        />
        <Button
          v-if="canDeleteRecord"
          type="button"
          @click="deleteDialogOpen = true"
          :disabled="loading || saving || deletingRecord"
          variant="danger"
          class="gap-1.5 flex-shrink-0"
          aria-label="Delete record"
        >
          <Trash2 class="w-4 h-4" />
          <span class="hidden sm:inline">Delete</span>
        </Button>
        <Button
          v-if="!isReadOnlyForm"
          type="button"
          @click="handleSave"
          :loading="saving"
          :disabled="loading"
          variant="primary"
          class="gap-2 flex-shrink-0"
        >
          <Save class="w-4 h-4" />
          <span>Save</span>
        </Button>
      </div>
    </div>

    <!-- Document Flow Banner (feature-flagged) -->
    <FlowBanner
      v-if="meta && currentRecordId !== null"
      :hdrId="hdrId"
      :recordId="currentRecordId"
      :dirty="dirty"
      :refreshNonce="flowRefreshNonce"
      @editability-change="handleFlowEditability"
      @record-replaced="handleFlowRecordReplaced"
    />

    <!-- Read-Only Flow Lock Banner -->
    <div
      v-if="isFlowLocked"
      class="flex items-center gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200"
    >
      <AlertTriangle class="w-4 h-4 flex-shrink-0" />
      <span>{{ lockBannerText }}</span>
    </div>

    <!-- Draft Restore Banner -->
    <div
      v-if="availableDraft"
      class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-brand-50 dark:bg-brand-900/30 border border-brand-600/30 text-sm text-gray-800 dark:text-gray-100"
    >
      <div class="flex items-center gap-2">
        <RotateCcw class="w-4 h-4 text-brand-600 flex-shrink-0" />
        <span>An unsaved draft was found for this form.</span>
      </div>
      <div class="flex items-center gap-2">
        <Button type="button" size="sm" variant="secondary" @click="discardDraft">Discard</Button>
        <Button type="button" size="sm" variant="primary" @click="restoreDraft">Restore draft</Button>
      </div>
    </div>

    <!-- Schema Stale Review Banner -->
    <div
      v-if="staleReviewBanner"
      class="flex items-center gap-2.5 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-sm text-blue-800 dark:text-blue-200"
    >
      <Info class="w-4 h-4 flex-shrink-0" />
      <span>The form configuration was refreshed. Please review your entries before saving again.</span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="space-y-4">
      <Skeleton className="h-16 w-full rounded-xl" v-for="i in 4" :key="i" />
    </div>

    <!-- Error -->
    <ErrorState v-else-if="error" :error="error" :onRetry="loadForm" />

    <!-- Form Content -->
    <template v-else-if="meta">
      <!-- Horizontal Tabs Bar (only when >1 tab) -->
      <div
        v-if="visibleTabs.length > 1"
        role="tablist"
        class="flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-800 pb-1"
      >
        <button
          v-for="(tab, idx) in visibleTabs"
          :key="tab.caption || idx"
          type="button"
          role="tab"
          :aria-selected="activeTabIndex === idx"
          @click="activeTabIndex = idx"
          class="px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap min-h-[44px] transition-colors"
          :class="
            activeTabIndex === idx
              ? 'bg-white dark:bg-gray-900 text-brand-600 border-b-2 border-brand-600'
              : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
          "
        >
          {{ tab.caption || `Tab ${idx + 1}` }}
        </button>
      </div>

      <!-- Active Tab Fields -->
      <div
        v-if="currentTab"
        class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-6"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <template v-for="(field, fIdx) in currentTab.fields" :key="field.name || `layout-${fIdx}`">
            <!-- Skip hidden and ID fields -->
            <template v-if="!field.hidden && !field.isId">
              <!-- Divider (hr) -->
              <hr
                v-if="field.widget === 'hr'"
                class="sm:col-span-2 border-gray-200 dark:border-gray-800 my-1"
              />

              <!-- Sanitized Label -->
              <div
                v-else-if="field.widget === 'label'"
                class="sm:col-span-2 text-xs text-gray-600 dark:text-gray-400"
              >
                <SafeHtml :html="field.text || field.caption || ''" />
              </div>

              <!-- Embedded Grid -->
              <div
                v-else-if="field.widget === 'grid' && field.gridHdrId && meta.grids[String(field.gridHdrId)] && grids[String(field.gridHdrId)]"
                class="sm:col-span-2 pt-2"
              >
                <GridEditor
                  :gridMeta="meta.grids[String(field.gridHdrId)]!"
                  :rows="grids[String(field.gridHdrId)]!.rows"
                  :deleted="grids[String(field.gridHdrId)]!.deleted"
                  :headerContext="header"
                  :readonly="isReadOnlyForm"
                  :errors="fieldErrors"
                  :focusRowIndex="focusGridRow?.gridHdrId === String(field.gridHdrId) ? focusGridRow.rowIndex : null"
                  @update:rows="(rows) => handleGridRowsUpdate(String(field.gridHdrId), rows)"
                  @update:deleted="(del) => handleGridDeletedUpdate(String(field.gridHdrId), del)"
                />
              </div>

              <!-- Regular Data Field -->
              <div
                v-else-if="field.name"
                :class="{
                  'sm:col-span-2': field.widget === 'textarea',
                }"
              >
                <label
                  v-if="field.caption"
                  :for="`field-${field.name}`"
                  class="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  <span>{{ field.caption }}</span>
                  <span
                    v-if="field.widget === 'formula' || (field.expression && !field.pickerHdrId)"
                    class="inline-flex items-center gap-0.5 text-[11px] font-normal text-gray-400"
                    :title="
                      isUnsupportedField(field)
                        ? 'Calculated by the server'
                        : 'Totals are recalculated by the system when the document moves to the next step'
                    "
                  >
                    <Info class="w-3 h-3" />
                    <span>{{ isUnsupportedField(field) ? 'Server' : 'Est.' }}</span>
                  </span>
                </label>
                <div v-else-if="field.inlineWithPrevious" class="hidden sm:block h-5" />

                <!-- Picker Field -->
                <div v-if="field.widget === 'picker'" class="flex gap-2">
                  <input
                    :id="`field-${field.name}`"
                    :value="String(header[field.name] ?? '')"
                    type="text"
                    readonly
                    class="flex-1 px-3.5 py-2.5 bg-gray-100 dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px]"
                  />
                  <button
                    v-if="!isReadOnlyForm && !field.readonly && header[field.name]"
                    type="button"
                    @click="clearPicker(field)"
                    aria-label="Clear selection"
                    class="px-2.5 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 min-h-[44px]"
                  >
                    <X class="w-4 h-4" />
                  </button>
                  <Button
                    v-if="!isReadOnlyForm && !field.readonly"
                    type="button"
                    @click="openPicker(field)"
                    variant="secondary"
                  >
                    Pick
                  </Button>
                </div>

                <!-- Textarea -->
                <textarea
                  v-else-if="field.widget === 'textarea'"
                  :id="`field-${field.name}`"
                  v-model="header[field.name] as string"
                  @input="handleInput(field.name)"
                  :readonly="isFieldReadonly(field)"
                  rows="3"
                  class="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-600"
                  :class="isFieldReadonly(field) ? 'bg-gray-100 dark:bg-gray-800/60' : 'bg-gray-50 dark:bg-gray-800'"
                />

                <!-- Boolean Checkbox -->
                <label
                  v-else-if="field.widget === 'boolean' || field.type === 'boolean'"
                  class="inline-flex items-center gap-2 min-h-[44px] cursor-pointer"
                >
                  <input
                    :id="`field-${field.name}`"
                    v-model="header[field.name]"
                    type="checkbox"
                    :disabled="isFieldReadonly(field)"
                    @change="handleInput(field.name)"
                    class="w-5 h-5 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
                  />
                  <span class="text-sm text-gray-700 dark:text-gray-300">{{ field.caption }}</span>
                </label>

                <!-- Combo / Select Field -->
                <SelectField
                  v-else-if="field.widget && COMBO_WIDGETS.has(field.widget)"
                  :id="`field-${field.name}`"
                  :hdrId="hdrId"
                  :fieldName="field.name"
                  :modelValue="header[field.name]"
                  :disabled="isFieldReadonly(field)"
                  :hasError="Boolean(fieldErrors[`header.${field.name}`])"
                  @update:modelValue="(v) => { header[field.name] = v; handleInput(field.name) }"
                />

                <!-- Formula Field (formatted read-only display) -->
                <input
                  v-else-if="field.widget === 'formula' || (field.expression && !field.pickerHdrId)"
                  :id="`field-${field.name}`"
                  :value="formatFormulaDisplay(field)"
                  type="text"
                  readonly
                  class="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-800/60 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px] tabular-nums"
                  :class="field.type === 'money' || field.type === 'number' || field.type === 'integer' ? 'text-right font-semibold' : ''"
                />

                <!-- Standard Input (text, date, datetime, integer, number, money, fallback) -->
                <input
                  v-else
                  :id="`field-${field.name}`"
                  v-model="header[field.name]"
                  @input="handleInput(field.name)"
                  :type="
                    field.type === 'date'
                      ? 'date'
                      : field.type === 'datetime'
                        ? 'datetime-local'
                        : field.type === 'integer' || field.type === 'number' || field.type === 'money'
                          ? 'number'
                          : 'text'
                  "
                  :step="field.type === 'money' || field.type === 'number' ? 'any' : undefined"
                  :inputmode="field.type === 'money' || field.type === 'number' ? 'decimal' : field.type === 'integer' ? 'numeric' : undefined"
                  :readonly="isFieldReadonly(field)"
                  class="w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg text-base sm:text-sm text-gray-900 dark:text-gray-100 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-brand-600"
                  :class="[
                    isFieldReadonly(field) ? 'bg-gray-100 dark:bg-gray-800/60' : 'bg-gray-50 dark:bg-gray-800',
                    fieldErrors[`header.${field.name}`] ? 'border-red-500 focus:ring-red-500' : '',
                  ]"
                />

                <p
                  v-if="fieldErrors[`header.${field.name}`]"
                  class="mt-1 text-xs text-red-600 dark:text-red-400"
                >
                  {{ fieldErrors[`header.${field.name}`] }}
                </p>
              </div>
            </template>
          </template>
        </div>
      </div>
    </template>

    <!-- Mobile Sticky Bottom Action Bar (lifts above virtual keyboard via visualViewport) -->
    <div
      v-if="meta && !loading && !isReadOnlyForm"
      class="sm:hidden fixed inset-x-0 z-30 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-t border-gray-200 dark:border-gray-800 px-4 py-2.5 pb-safe flex items-center justify-between gap-2"
      :style="{ bottom: `${keyboardInsetPx}px` }"
    >
      <CommandBar
        :hdrId="hdrId"
        :commands="meta.commands"
        mode="form"
        :variables="meta.variables"
        :header="header"
        :recordId="currentRecordId"
        :dirty="dirty"
        :onSave="handleSave"
        @refresh="loadForm"
        @command-completed="flowRefreshNonce++"
      />
      <Button
        type="button"
        @click="handleSave"
        :loading="saving"
        variant="primary"
        class="gap-2 ml-auto"
      >
        <Save class="w-4 h-4" />
        <span>Save</span>
      </Button>
    </div>

    <PickerSheet
      v-if="activePickerField?.pickerHdrId"
      :isOpen="isPickerOpen"
      :pickerHdrId="activePickerField.pickerHdrId"
      @close="isPickerOpen = false"
      @select="handlePick"
    />

    <Dialog
      :isOpen="ruleDialogOpen"
      :title="ruleDialogTitle"
      :message="ruleDialogMessage"
      confirmText="OK"
      cancelText="Close"
      @confirm="ruleDialogOpen = false"
      @cancel="ruleDialogOpen = false"
    />

    <Dialog
      :isOpen="deleteDialogOpen"
      :title="`Delete ${pageTitle}?`"
      message="This will permanently remove the record and its line items."
      confirmText="Delete"
      cancelText="Cancel"
      danger
      :loading="deletingRecord"
      @confirm="confirmDeleteRecord"
      @cancel="() => { if (!deletingRecord) deleteDialogOpen = false }"
    />

    <Dialog
      :isOpen="leaveDialogOpen"
      title="Unsaved changes"
      message="You have unsaved changes on this form. Leave without saving?"
      confirmText="Leave"
      cancelText="Stay"
      danger
      @confirm="confirmLeave"
      @cancel="cancelLeave"
    />
  </div>
</template>
