import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'info'
  message: string
  requestId?: string
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<ToastMessage[]>()
  const isMenuOpen = ref(false)

  function showToast(message: string, type: 'success' | 'error' | 'info' = 'info', requestId?: string) {
    if (!toasts.value) toasts.value = []
    const id = Math.random().toString(36).substr(2, 9)
    toasts.value.push({ id, message, type, requestId })
    if (type !== 'error') {
      setTimeout(() => {
        removeToast(id)
      }, 4000)
    }
  }

  function removeToast(id: string) {
    if (!toasts.value) return
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function toggleMenu() {
    isMenuOpen.value = !isMenuOpen.value
  }

  return {
    toasts,
    isMenuOpen,
    showToast,
    removeToast,
    toggleMenu,
  }
})
