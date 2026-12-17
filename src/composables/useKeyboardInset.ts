import { ref, onMounted, onUnmounted } from 'vue'

/**
 * Tracks mobile virtual keyboard height via visualViewport so sticky
 * bottom action bars stay visible above the on-screen keyboard.
 */
export function useKeyboardInset() {
  const insetPx = ref(0)

  function update() {
    if (typeof window === 'undefined' || !window.visualViewport) {
      insetPx.value = 0
      return
    }
    const vv = window.visualViewport
    const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
    insetPx.value = diff > 60 ? Math.round(diff) : 0
  }

  onMounted(() => {
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.addEventListener('resize', update)
      window.visualViewport.addEventListener('scroll', update)
      update()
    }
  })

  onUnmounted(() => {
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.removeEventListener('resize', update)
      window.visualViewport.removeEventListener('scroll', update)
    }
  })

  return { insetPx }
}
