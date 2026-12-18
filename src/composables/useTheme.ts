import { ref, computed } from 'vue'

export type ThemeMode = 'dark' | 'light'

const THEME_STORAGE_KEY = 'theme'

function readStoredTheme(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'dark'
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

const theme = ref<ThemeMode>(readStoredTheme())

function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', mode === 'dark')
}

export function initTheme(): ThemeMode {
  const mode = readStoredTheme()
  theme.value = mode
  applyThemeToDom(mode)
  return mode
}

export function setTheme(mode: ThemeMode) {
  theme.value = mode
  applyThemeToDom(mode)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    } catch {
      // ignore storage errors
    }
  }
}

export function toggleTheme() {
  setTheme(theme.value === 'dark' ? 'light' : 'dark')
}

export function useTheme() {
  const isDark = computed(() => theme.value === 'dark')
  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
    initTheme,
  }
}
