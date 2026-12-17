<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getRecordFlow, runFlowTransition } from '../../api/endpoints/flow'
import type { FlowResponse, FlowTransition } from '../../api/schemas/flow'
import type { FormRecord } from '../../api/schemas/form'
import { ApiError } from '../../api/errors'
import { toDisplay } from '../../api/adapters/value'
import { features } from '../../config/features'
import { useUiStore } from '../../stores/ui'
import Badge from '../../components/ui/Badge.vue'
import Button from '../../components/ui/Button.vue'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import Dialog from '../../components/ui/Dialog.vue'
import { History, ArrowRight, CheckCircle2, XCircle, Loader2 } from '@lucide/vue'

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

const props = defineProps<{
  hdrId: number
  recordId: number | null
  dirty?: boolean
  refreshNonce?: number
  enabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'editability-change', payload: { canEdit: boolean; lockMessage: string | null }): void
  (e: 'record-replaced', record: FormRecord): void
  (e: 'flow-updated', flow: FlowResponse): void
}>()

const uiStore = useUiStore()

const isEnabled = computed(() => props.enabled ?? features.flow)
const canLoadFlow = computed(() => isEnabled.value && props.recordId !== null)

const isHistoryOpen = ref(false)
const pendingTransition = ref<FlowTransition | null>(null)
const isConfirmOpen = ref(false)
const transitioning = ref(false)
const isPolling = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | null = null

const flowQuery = useQuery({
  queryKey: computed(() => ['flow', props.hdrId, props.recordId]),
  enabled: canLoadFlow,
  queryFn: () => getRecordFlow(props.hdrId, props.recordId!),
  staleTime: 0,
})

const flow = computed(() => flowQuery.data.value ?? null)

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

function stateLabelBySeq(seq: number): string {
  const f = flow.value
  if (!f) return String(seq)
  if (f.current.seq === seq) return f.current.label
  const found = f.states.find((s) => s.seq === seq)
  return found ? found.label : String(seq)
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
  return `Move from ${f.current.label} to ${t.label}?`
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
    await flowQuery.refetch()
    uiStore.showToast(data.message || `Moved to ${t.label}`, 'success')
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      if (err.code === 'conflict' && err.firstDetailCode === 'stale_state') {
        uiStore.showToast('The document state changed. Reloaded latest flow.', 'error', err.requestId)
      } else {
        uiStore.showToast(err.userMessage, 'error', err.requestId)
      }
    } else {
      uiStore.showToast('The transition result is unknown. Reloading document flow.', 'error')
    }
    await flowQuery.refetch()
  } finally {
    transitioning.value = false
  }
}
</script>

<template>
  <div
    v-if="canLoadFlow && flow"
    class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
  >
    <div class="flex items-center gap-2.5">
      <button
        type="button"
        @click="isHistoryOpen = true"
        class="inline-flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        title="View document flow history"
      >
        <Badge :text="flow.current.label" :color="safeColor(flow.current.color)" />
        <span class="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-brand-600">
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

    <!-- Transition buttons (ONLY when transitionsKnown && transitions non-empty) -->
    <div v-if="availableTransitions.length > 0" class="flex flex-wrap items-center gap-2">
      <Button
        v-for="t in availableTransitions"
        :key="t.to"
        type="button"
        size="sm"
        variant="secondary"
        :loading="transitioning"
        :disabled="transitioning || isPolling"
        class="gap-1.5"
        @click="requestTransition(t)"
      >
        <span>{{ t.label }}</span>
        <ArrowRight class="w-3.5 h-3.5" />
      </Button>
    </div>

    <!-- History Sheet -->
    <BottomSheet :isOpen="isHistoryOpen" title="Document Flow History" @close="isHistoryOpen = false">
      <div v-if="flow.history.length === 0" class="py-6 text-center text-sm text-gray-500">
        No flow history yet.
      </div>
      <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
        <li
          v-for="item in flow.history"
          :key="item.flowId"
          class="py-3 flex items-start justify-between gap-3"
        >
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
              <CheckCircle2 v-if="item.ok !== false" class="w-4 h-4 text-green-600 flex-shrink-0" />
              <XCircle v-else class="w-4 h-4 text-red-600 flex-shrink-0" />
              <span>{{ stateLabelBySeq(item.from) }} → {{ stateLabelBySeq(item.to) }}</span>
            </div>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              {{ item.user || 'System' }} · {{ toDisplay(item.at, 'datetime', 0) }}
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
    </BottomSheet>

    <!-- Transition Confirmation Dialog -->
    <Dialog
      :isOpen="isConfirmOpen"
      title="Confirm state change"
      :message="confirmMessage"
      confirmText="Confirm"
      cancelText="Cancel"
      @confirm="confirmTransition"
      @cancel="isConfirmOpen = false; pendingTransition = null"
    />
  </div>
</template>
