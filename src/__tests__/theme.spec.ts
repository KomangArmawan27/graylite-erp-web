import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { initTheme, useTheme } from '../composables/useTheme'
import LoginView from '../features/auth/LoginView.vue'

describe('Dark / Light theme toggle', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('defaults to dark mode and adds .dark class when localStorage is empty', () => {
    const mode = initTheme()
    const { theme, isDark } = useTheme()

    expect(mode).toBe('dark')
    expect(theme.value).toBe('dark')
    expect(isDark.value).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('toggles between dark and light mode and persists preference to localStorage', () => {
    initTheme()
    const { theme, isDark, toggleTheme } = useTheme()

    toggleTheme()
    expect(theme.value).toBe('light')
    expect(isDark.value).toBe(false)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')

    // Reloading with 'light' persisted stays light
    document.documentElement.classList.add('dark')
    expect(initTheme()).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    // Toggle back to dark
    toggleTheme()
    expect(theme.value).toBe('dark')
    expect(isDark.value).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('switches theme via the toggle button in LoginView', async () => {
    initTheme()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/login', component: LoginView }],
    })
    await router.push('/login')
    await router.isReady()

    const wrapper = mount(LoginView, {
      global: { plugins: [createPinia(), router] },
    })

    const toggleBtn = wrapper.find('button[aria-label="Switch to light mode"]')
    expect(toggleBtn.exists()).toBe(true)
    expect(toggleBtn.attributes('aria-pressed')).toBe('true')

    await toggleBtn.trigger('click')
    await nextTick()

    expect(document.documentElement.classList.contains('dark')).toBe(false)
    const darkBtn = wrapper.find('button[aria-label="Switch to dark mode"]')
    expect(darkBtn.exists()).toBe(true)
    expect(darkBtn.attributes('aria-pressed')).toBe('false')
  })
})
