<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { getRecordFlow, runFlowTransition } from '../../api/endpoints/flow'
import type { FlowResponse, FlowTransition } from '../../api/schemas/flow'
import type { FormRecord } from '../../api/schemas/form'
import { ApiError } from '../../api/errors'
import { toDisplay } from '../../api/adapters/value'
import { features } from '../../config/features'
import { useUiStore } from '../../stores/ui'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/Button.vue'
import Skeleton from '../../components/ui/Skeleton.vue'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Dialog from '../../components/ui/Dialog.vue'
import {
  History,
  ArrowRight,
  Lock,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  RefreshCw,
} from '@lucide/vue'

const COLOR_ALLOWLIST = new Set([
  'red',
  'blue',
  'green',
  'orange',
  'black',
  'gray',
  'grey',
  'purple',
  'teal',
])

const props = withDefaults(
  defineProps<{
    hdrId: number
    recordId: number | null
    dirty?: boolean
    refreshNonce?: number
    enabled?: boolean | null
  }>(),
  {
    dirty: false,
    enabled: null,
  }
)

const emit = defineEmits<{
  (e: 'editability-change', payload: { canEdit: boolean; lockMessage: string | null }): void
  (e: 'record-replaced', record: FormRecord): void
  (e: 'flow-updated', flow: FlowResponse): void
}>()

const uiStore = useUiStore()
const queryClient = useQueryClient()

const isEnabled = computed(() => props.enabled ?? features.flow)
const canLoadFlow = computed(() => isEnabled.value && props.recordId !== null)

const isHistoryOpen = ref(false)
const pendingTransition = ref<FlowTransition | null>(null)
const isConfirmOpen = ref(false)
const transitioning = ref(false)
const activeTransitionTo = ref<number | null>(null)
const isPolling = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | null = null

const flowQuery = useQuery({
  queryKey: computed(() => ['flow', props.hdrId, props.recordId]),
  enabled: canLoadFlow,
  queryFn: async () => {
    try {
      return await getRecordFlow(props.hdrId, props.recordId!)
    } catch (err) {
      // Master-data forms without docflow_seq/doctype_id return 404 flow_not_supported:
      // treat cleanly as "no workflow on this form", never an error.
      if (err instanceof ApiError && err.isFlowNotSupported) {
        return null
      }
      throw err
    }
  },
  staleTime: 0,
})

const flow = computed(() => flowQuery.data.value ?? null)

const loadError = computed(() => {
  const err = flowQuery.error.value
  if (!err) return null
  if (err instanceof ApiError && err.isFlowNotSupported) return null
  return err
})

const loadErrorMessage = computed(() => {
  const err = loadError.value
  if (!err) return ''
  return err instanceof ApiError ? err.userMessage : 'Could not load document flow.'
})

const loadErrorRequestId = computed(() =>
  loadError.value instanceof ApiError ? loadError.value.requestId : undefined
)

watch(
  () => props.refreshNonce,
  () => {
    if (canLoadFlow.value) {
      void flowQuery.refetch()
    }
  }
)

watch(
  flow,
  (val) => {
    if (!val) return
    const canEdit = val.current.canEdit !== false
    let lockMessage: string | null = null
    if (!canEdit) {
      lockMessage = val.current.stateAllowsEdit
        ? 'This document is locked by the current rules.'
        : 'This document can no longer be edited.'
    }
    emit('editability-change', { canEdit, lockMessage })
    emit('flow-updated', val)
  },
  { immediate: true }
)

onUnmounted(() => {
  if (pollTimer) clearTimeout(pollTimer)
})

function safeColor(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim().toLowerCase()
  if (COLOR_ALLOWLIST.has(trimmed) || /^#([0-9a-f]{3}){1,2}$/i.test(trimmed)) {
    return trimmed
  }
  return null
}

const availableTransitions = computed(() => {
  const f = flow.value
  if (!f || !f.transitionsKnown || !f.transitions || f.transitions.length === 0) {
    return []
  }
  return f.transitions
})

const orderedStates = computed(() => {
  const f = flow.value
  if (!f) return []
  return [...f.states].sort((a, b) => (a.idx ?? a.seq) - (b.idx ?? b.seq))
})

const visitedSeqs = computed(() => {
  const set = new Set<number>()
  const f = flow.value
  if (!f) return set
  set.add(f.current.seq)
  for (const h of f.history) {
    if (typeof h.from === 'number') set.add(h.from)
    if (typeof h.to === 'number') set.add(h.to)
  }
  return set
})

function stateLabelBySeq(seq: number | null | undefined): string {
  if (seq === null || seq === undefined) return 'Initial'
  const f = flow.value
  if (!f) return String(seq)
  if (f.current.seq === seq) return f.current.label
  const found = f.states.find((s) => s.seq === seq)
  return found ? found.label : String(seq)
}

function transitionButtonClass(t: FlowTransition): string {
  const color = safeColor(t.color)
  if (color === 'green') {
    return 'border-green-600/30 text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/40'
  }
  if (color === 'red') {
    return 'border-red-600/30 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40'
  }
  if (color === 'blue') {
    return 'border-blue-600/30 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40'
  }
  return 'border-brand-600/30 text-brand-700 dark:text-brand-300 bg-brand-50/70 dark:bg-brand-900/20 hover:bg-brand-50 dark:hover:bg-brand-900/40'
}

function requestTransition(t: FlowTransition) {
  if (transitioning.value || isPolling.value) return
  if (props.dirty) {
    uiStore.showToast('Please save your changes before changing document state.', 'info')
    return
  }
  pendingTransition.value = t
  isConfirmOpen.value = true
}

const confirmMessage = computed(() => {
  const t = pendingTransition.value
  const f = flow.value
  if (!t || !f) return ''
  if (t.confirm) return t.confirm
  const targetLabel = stateLabelBySeq(t.to)
  const lockNote = t.locksDocument ? ' This will lock the document from further editing.' : ''
  return `Apply "${t.label}" (${f.current.label} → ${targetLabel})?${lockNote}`
})

function startPolling(initialSeq: number) {
  isPolling.value = true
  let attempts = 0
  const maxAttempts = 15 // 15 * 2s = 30s

  const tick = async () => {
    attempts++
    try {
      const refreshed = await flowQuery.refetch()
      if (refreshed.data && refreshed.data.current.seq !== initialSeq) {
        isPolling.value = false
        await queryClient.invalidateQueries({ queryKey: ['rows'] })
        uiStore.showToast(`Document moved to ${refreshed.data.current.label}`, 'success')
        return
      }
    } catch {
      // continue polling until maxAttempts
    }
    if (attempts >= maxAttempts) {
      isPolling.value = false
      uiStore.showToast('Still processing. Refresh the document shortly to see the latest state.', 'info')
      return
    }
    pollTimer = setTimeout(() => {
      void tick()
    }, 2000)
  }

  pollTimer = setTimeout(() => {
    void tick()
  }, 2000)
}

async function confirmTransition() {
  const t = pendingTransition.value
  const f = flow.value
  isConfirmOpen.value = false
  pendingTransition.value = null
  if (!t || !f || props.recordId === null) return

  transitioning.value = true
  activeTransitionTo.value = t.to
  const initialSeq = f.current.seq
  const idempotencyKey =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`

  try {
    const { status, data } = await runFlowTransition(
      props.hdrId,
      props.recordId,
      { from: initialSeq, to: t.to },
      idempotencyKey
    )

    if (status === 202 || data.status === 'pending') {
      uiStore.showToast('Processing state change...', 'info')
      startPolling(initialSeq)
      return
    }

    if (data.record) {
      emit('record-replaced', data.record)
    }
    if (data.flow) {
      queryClient.setQueryData(['flow', props.hdrId, props.recordId], data.flow)
    } else {
      await flowQuery.refetch()
    }
    await queryClient.invalidateQueries({ queryKey: ['rows'] })

    const newLabel = data.flow?.current.label || stateLabelBySeq(t.to)
    const generatedDocNo =
      (typeof data.record?.header?.doc_no === 'string' && data.record.header.doc_no.trim()) ||
      (data.docNo && data.docNo.trim()) ||
      ''
    const toastMsg =
      data.message ||
      (generatedDocNo ? `Moved to ${newLabel} (${generatedDocNo})` : `Moved to ${newLabel}`)
    uiStore.showToast(toastMsg, 'success')
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      if (err.isStaleState) {
        uiStore.showToast('The document state changed. Reloaded latest flow.', 'error', err.requestId)
      } else if (err.code === 'transition_not_allowed') {
        uiStore.showToast('This status transition is not allowed.', 'error', err.requestId)
      } else {
        uiStore.showToast(err.userMessage, 'error', err.requestId)
      }
    } else {
      uiStore.showToast('The transition result is unknown. Reloading document flow.', 'error')
    }
    await flowQuery.refetch()
  } finally {
    transitioning.value = false
    activeTransitionTo.value = null
  }
}
</script>

<template>
  <!-- Loading Skeleton -->
  <div v-if="canLoadFlow && flowQuery.isLoading.value" class="rounded-2xl">
    <Skeleton className="h-14 w-full rounded-2xl" />
  </div>

  <!-- Non-404 Error Banner -->
  <div
    v-else-if="canLoadFlow && loadError"
    class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300"
  >
    <div class="flex items-center gap-2 min-w-0">
      <AlertCircle class="w-4 h-4 flex-shrink-0" />
      <span class="truncate">
        {{ loadErrorMessage }}
        <span v-if="loadErrorRequestId" class="font-mono text-xs opacity-75 ml-1">({{ loadErrorRequestId }})</span>
      </span>
    </div>
    <Button type="button" size="sm" variant="secondary" @click="flowQuery.refetch()" class="gap-1">
      <RefreshCw class="w-3.5 h-3.5" />
      <span>Retry</span>
    </Button>
  </div>

  <!-- Flow Card -->
  <div
    v-else-if="canLoadFlow && flow"
    class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
  >
    <!-- Current Status & History -->
    <div class="flex flex-wrap items-center gap-2.5">
      <span class="text-xs font-semibold uppercase tracking-wider text-gray-400">Status</span>
      <button
        type="button"
        @click="isHistoryOpen = true"
        class="inline-flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 min-h-[36px]"
        title="View document flow history and workflow states"
      >
        <Badge :text="flow.current.label" :color="safeColor(flow.current.color)" />
        <span class="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-brand-600 dark:hover:text-brand-400">
          <History class="w-3.5 h-3.5" />
          <span>History ({{ flow.history.length }})</span>
        </span>
      </button>

      <span
        v-if="isPolling"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-400"
      >
        <Loader2 class="w-3.5 h-3.5 animate-spin" />
        <span>Processing...</span>
      </span>
    </div>

    <!-- Apply Flow State Transition Buttons (ONLY when transitionsKnown && transitions non-empty) -->
    <div v-if="availableTransitions.length > 0" class="flex flex-wrap items-center gap-2">
      <button
        v-for="t in availableTransitions"
        :key="t.to"
        type="button"
        :disabled="transitioning || isPolling"
        :title="`${t.label} → ${stateLabelBySeq(t.to)}`"
        @click="requestTransition(t)"
        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors min-h-[44px] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        :class="transitionButtonClass(t)"
      >
        <Loader2
          v-if="transitioning && activeTransitionTo === t.to"
          class="w-4 h-4 animate-spin"
        />
        <Lock v-else-if="t.locksDocument" class="w-3.5 h-3.5" />
        <ArrowRight v-else class="w-3.5 h-3.5" />
        <span>{{ t.label }}</span>
      </button>
    </div>

    <!-- History & Configured States Sheet -->
    <BottomSheet :isOpen="isHistoryOpen" title="Document Flow" @close="isHistoryOpen = false">
      <div class="space-y-5">
        <!-- Configured States Reference (non-linear, marks Current & Visited from history) -->
        <div v-if="orderedStates.length > 0" class="space-y-2">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-gray-400">
            Workflow States
          </h4>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="st in orderedStates"
              :key="st.seq"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border"
              :class="
                st.seq === flow.current.seq
                  ? 'bg-brand-600 text-white border-brand-600 font-semibold'
                  : visitedSeqs.has(st.seq)
                    ? 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-300 dark:border-gray-700'
                    : 'bg-white dark:bg-gray-900 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-gray-800'
              "
            >
              <CheckCircle2 v-if="st.seq !== flow.current.seq && visitedSeqs.has(st.seq)" class="w-3 h-3 text-green-600" />
              <span>{{ st.label }}</span>
            </span>
          </div>
        </div>

        <!-- History Timeline -->
        <div class="space-y-2">
          <h4 class="text-xs font-semibold uppercase tracking-wider text-gray-400">
            History
          </h4>
          <div v-if="flow.history.length === 0" class="py-4 text-center text-sm text-gray-500">
            No flow transitions recorded yet.
          </div>
          <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
            <li
              v-for="item in flow.history"
              :key="String(item.flowId)"
              class="py-3 flex items-start justify-between gap-3"
            >
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
                  <CheckCircle2 v-if="item.ok !== false" class="w-4 h-4 text-green-600 flex-shrink-0" />
                  <XCircle v-else class="w-4 h-4 text-red-600 flex-shrink-0" />
                  <span>{{ stateLabelBySeq(item.from) }} → {{ stateLabelBySeq(item.to) }}</span>
                </div>
                <p class="text-xs text-gray-500 dark:text-gray-400">
                  {{ item.user || 'System' }}
                  <span v-if="item.at"> · {{ toDisplay(item.at, 'datetime', 0) }}</span>
                </p>
                <p v-if="item.message" class="text-xs text-gray-600 dark:text-gray-300">
                  {{ item.message }}
                </p>
              </div>
              <span v-if="item.docNo" class="text-xs font-mono text-gray-500 flex-shrink-0">
                {{ item.docNo }}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </BottomSheet>

    <!-- Transition Confirmation Dialog -->
    <Dialog
      :isOpen="isConfirmOpen"
      title="Confirm state change"
      :message="confirmMessage"
      confirmText="Confirm"
      cancelText="Cancel"
      :danger="pendingTransition?.to === 255"
      :loading="transitioning"
      @confirm="confirmTransition"
      @cancel="() => { if (!transitioning) { isConfirmOpen = false; pendingTransition = null } }"
    />
  </div>
</template>
