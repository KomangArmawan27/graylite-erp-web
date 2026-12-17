<script setup lang="ts">
import { ref, computed } from 'vue'
import { Dialog as HeadlessDialog, DialogPanel, DialogTitle, TransitionRoot, TransitionChild } from '@headlessui/vue'
import { runScreenCommand } from '../../api/endpoints/commands'
import { ApiError } from '../../api/errors'
import type { AdaptedCommand } from '../../api/adapters/browser'
import type { AdaptedVariable } from '../../api/adapters/form'
import { features } from '../../config/features'
import { useUiStore } from '../../stores/ui'
import {
  buildCommandValues,
  screenHasDocIdVariable,
  executeCommandActions,
} from './useCommands'
import Button from '../../components/ui/Button.vue'
import Dialog from '../../components/ui/Dialog.vue'
import BottomSheet from '../../components/ui/BottomSheet.vue'
import { MoreHorizontal, Terminal } from '@lucide/vue'

const props = withDefaults(
  defineProps<{
    hdrId: number
    commands: AdaptedCommand[]
    mode: 'form' | 'browser'
    variables?: AdaptedVariable[]
    header?: Record<string, unknown>
    recordId?: number | null
    dirty?: boolean
    onSave?: () => Promise<boolean>
    enabled?: boolean | null
  }>(),
  {
    dirty: false,
    enabled: null,
  }
)

const emit = defineEmits<{
  (e: 'refresh'): void
  (e: 'command-completed'): void
}>()

const uiStore = useUiStore()

const isEnabled = computed(() => props.enabled ?? features.commands)
const isVisible = computed(() => isEnabled.value && props.commands.length > 0)

const isSheetOpen = ref(false)
const runningCmdId = ref<number | null>(null)
const pendingCmd = ref<AdaptedCommand | null>(null)

const isDirtyDialogOpen = ref(false)
const isConfirmDialogOpen = ref(false)
const alertDialogOpen = ref(false)
const alertDialogTitle = ref('')
const alertDialogMessage = ref('')

const needsSavedDoc = computed(
  () => props.mode === 'form' && props.recordId == null && screenHasDocIdVariable(props.variables)
)

function showAlert(title: string, message: string) {
  alertDialogTitle.value = title
  alertDialogMessage.value = message
  alertDialogOpen.value = true
}

function requestRunCommand(cmd: AdaptedCommand) {
  if (runningCmdId.value !== null) return
  if (needsSavedDoc.value) return
  isSheetOpen.value = false
  pendingCmd.value = cmd

  if (props.mode === 'form' && props.dirty) {
    isDirtyDialogOpen.value = true
    return
  }

  proceedToConfirmOrExecute(cmd)
}

function proceedToConfirmOrExecute(cmd: AdaptedCommand) {
  if (cmd.confirm) {
    isConfirmDialogOpen.value = true
    return
  }
  void executeCommand(cmd)
}

async function handleSaveAndRun() {
  const cmd = pendingCmd.value
  isDirtyDialogOpen.value = false
  if (!cmd) return

  if (props.onSave) {
    const savedOk = await props.onSave()
    if (!savedOk) {
      pendingCmd.value = null
      return
    }
  }
  proceedToConfirmOrExecute(cmd)
}

function handleRunWithoutSaving() {
  const cmd = pendingCmd.value
  isDirtyDialogOpen.value = false
  if (!cmd) return
  proceedToConfirmOrExecute(cmd)
}

function handleCancelPending() {
  isDirtyDialogOpen.value = false
  isConfirmDialogOpen.value = false
  pendingCmd.value = null
}

function handleConfirmRun() {
  const cmd = pendingCmd.value
  isConfirmDialogOpen.value = false
  if (!cmd) return
  void executeCommand(cmd)
}

async function executeCommand(cmd: AdaptedCommand) {
  runningCmdId.value = cmd.id
  try {
    const values = buildCommandValues(props.variables, props.header)
    const res = await runScreenCommand(props.hdrId, cmd.id, values)

    if (res.dropped && res.dropped > 0 && import.meta.env.DEV) {
      console.warn(`Command ${cmd.id} reported ${res.dropped} dropped action(s).`)
    }

    if (!res.ok) {
      showAlert(cmd.name, res.message || 'Command failed.')
      return
    }

    await executeCommandActions(res.actions, {
      onRefresh: () => {
        emit('refresh')
      },
      onSave: async () => {
        if (props.onSave) await props.onSave()
      },
      onAlert: (msg) => {
        showAlert(cmd.name, msg)
      },
    })

    if (res.message) {
      uiStore.showToast(res.message, 'info')
    }
    emit('command-completed')
  } catch (err: unknown) {
    if (err instanceof ApiError) {
      if (err.code === 'network_error' || err.code === 'timeout') {
        showAlert(
          cmd.name,
          'The result is unknown. Check the document before trying again.'
        )
      } else {
        showAlert(cmd.name, err.userMessage)
      }
    } else {
      showAlert(cmd.name, 'The result is unknown. Check the document before trying again.')
    }
  } finally {
    runningCmdId.value = null
    pendingCmd.value = null
  }
}
</script>

<template>
  <template v-if="isVisible">
    <!-- Browser Overflow Trigger -->
    <div v-if="mode === 'browser'" class="inline-flex">
      <button
        type="button"
        @click="isSheetOpen = true"
        :disabled="runningCmdId !== null"
        aria-label="More actions"
        title="More actions"
        class="p-2 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-50"
      >
        <MoreHorizontal class="w-4 h-4" />
      </button>
    </div>

    <!-- Form Command Bar (desktop buttons + mobile More sheet button) -->
    <div v-else class="flex items-center gap-2">
      <!-- Desktop inline commands -->
      <div class="hidden sm:flex items-center gap-2 flex-wrap">
        <Button
          v-for="cmd in commands"
          :key="cmd.id"
          type="button"
          size="sm"
          variant="secondary"
          :loading="runningCmdId === cmd.id"
          :disabled="runningCmdId !== null || needsSavedDoc"
          :title="needsSavedDoc ? 'Save the document first' : cmd.name"
          @click="requestRunCommand(cmd)"
        >
          {{ cmd.name }}
        </Button>
      </div>

      <!-- Mobile More button -->
      <Button
        type="button"
        size="sm"
        variant="secondary"
        class="sm:hidden gap-1.5"
        :disabled="runningCmdId !== null"
        @click="isSheetOpen = true"
      >
        <MoreHorizontal class="w-4 h-4" />
        <span>More</span>
      </Button>
    </div>

    <!-- Commands Sheet (mobile form & browser overflow) -->
    <BottomSheet :isOpen="isSheetOpen" title="Actions" @close="isSheetOpen = false">
      <div class="space-y-2">
        <p v-if="needsSavedDoc" class="text-xs text-amber-600 dark:text-amber-400 px-1">
          Save the document first to run document actions.
        </p>
        <button
          v-for="cmd in commands"
          :key="cmd.id"
          type="button"
          :disabled="runningCmdId !== null || needsSavedDoc"
          @click="requestRunCommand(cmd)"
          class="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-left text-sm font-medium text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]"
        >
          <Terminal class="w-4 h-4 text-gray-400 flex-shrink-0" />
          <span class="truncate">{{ cmd.name }}</span>
        </button>
      </div>
    </BottomSheet>

    <!-- Unsaved changes dialog ("Save before running?") -->
    <TransitionRoot appear :show="isDirtyDialogOpen" as="template">
      <HeadlessDialog as="div" class="relative z-50" @close="handleCancelPending">
        <TransitionChild
          as="template"
          enter="duration-200 ease-out"
          enter-from="opacity-0"
          enter-to="opacity-100"
          leave="duration-150 ease-in"
          leave-from="opacity-100"
          leave-to="opacity-0"
        >
          <div class="fixed inset-0 bg-black/50 backdrop-blur-xs" />
        </TransitionChild>

        <div class="fixed inset-0 overflow-y-auto">
          <div class="flex min-h-full items-center justify-center p-4">
            <DialogPanel class="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl space-y-4">
              <DialogTitle as="h3" class="text-lg font-medium text-gray-900 dark:text-gray-100">
                Save before running?
              </DialogTitle>
              <p class="text-sm text-gray-500 dark:text-gray-400">
                You have unsaved changes on this document. Save before running "{{ pendingCmd?.name }}"?
              </p>
              <div class="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" @click="handleCancelPending">
                  Cancel
                </Button>
                <Button type="button" variant="secondary" @click="handleRunWithoutSaving">
                  Run without saving
                </Button>
                <Button type="button" variant="primary" @click="handleSaveAndRun">
                  Save and run
                </Button>
              </div>
            </DialogPanel>
          </div>
        </div>
      </HeadlessDialog>
    </TransitionRoot>

    <!-- Command confirmation dialog -->
    <Dialog
      :isOpen="isConfirmDialogOpen"
      :title="pendingCmd?.name || 'Confirm action'"
      :message="pendingCmd?.confirm || ''"
      confirmText="Run"
      cancelText="Cancel"
      @confirm="handleConfirmRun"
      @cancel="handleCancelPending"
    />

    <!-- Command alert/error dialog -->
    <Dialog
      :isOpen="alertDialogOpen"
      :title="alertDialogTitle || 'Notice'"
      :message="alertDialogMessage"
      confirmText="OK"
      cancelText="Close"
      @confirm="alertDialogOpen = false"
      @cancel="alertDialogOpen = false"
    />
  </template>
</template>
