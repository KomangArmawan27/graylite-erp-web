import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as apiLogin, logout as apiLogout, getCurrentUser } from '../api/endpoints/auth'
import { refreshAccessToken } from '../api/client'
import { queryClient } from '../api/queryClient'
import { tokenStore } from '../api/tokenStore'
import { clearUserDrafts } from '../lib/drafts'
import type { LoginRequest, LoginResponse } from '../api/schemas/auth'

export type AuthUser = LoginResponse['user']

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const accessToken = ref<string | null>(tokenStore.getAccessToken())
  const isAuthenticated = computed(() => !!accessToken.value)

  let bootstrapPromise: Promise<boolean> | null = null

  function setAccessToken(token: string | null) {
    tokenStore.setAccessToken(token)
    accessToken.value = token
  }

  function clearUserStorage(userId?: number | string | null) {
    if (typeof localStorage === 'undefined') return
    const prefixes = [
      'graylite_recent_screens',
      'graylite_sidebar_expanded',
      'graylite_sidebar_collapsed',
    ]
    if (userId != null) {
      prefixes.push(
        `sidebar.expanded.${userId}`,
        `sidebar.collapsed.${userId}`,
        `sidebar.recents.${userId}`,
        `browser.${userId}.`
      )
    }
    const keysToRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && prefixes.some((p) => k === p || k.startsWith(p))) {
        keysToRemove.push(k)
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k))
  }

  function clearLocalSession() {
    const uid = user.value?.id
    tokenStore.clear()
    accessToken.value = null
    user.value = null
    bootstrapPromise = null
    queryClient.clear()
    clearUserStorage(uid)
    void clearUserDrafts(String(uid ?? 'anon'))
  }

  async function login(credentials: LoginRequest) {
    const res = await apiLogin(credentials)
    setAccessToken(res.accessToken)
    if (res.refreshToken) {
      tokenStore.setRefreshToken(res.refreshToken)
    }
    user.value = res.user
  }

  async function logout() {
    try {
      await apiLogout()
    } catch {
      // ignore network/session errors during logout
    }
    clearLocalSession()
  }

  async function checkSession() {
    const token = tokenStore.getAccessToken()
    accessToken.value = token
    if (!token) return false
    try {
      const u = await getCurrentUser()
      user.value = { ...u, name: u.name ?? user.value?.name }
      return true
    } catch {
      clearLocalSession()
      return false
    }
  }

  async function bootstrapSession(): Promise<boolean> {
    if (tokenStore.getAccessToken()) {
      accessToken.value = tokenStore.getAccessToken()
      if (!user.value) {
        void checkSession()
      }
      return true
    }

    if (!tokenStore.getRefreshToken()) {
      accessToken.value = null
      return false
    }

    if (bootstrapPromise) {
      return bootstrapPromise
    }

    bootstrapPromise = (async () => {
      try {
        const newToken = await refreshAccessToken()
        accessToken.value = newToken
        const u = await getCurrentUser()
        user.value = { ...u, name: u.name ?? user.value?.name }
        return true
      } catch {
        clearLocalSession()
        return false
      } finally {
        bootstrapPromise = null
      }
    })()

    return bootstrapPromise
  }

  return {
    user,
    accessToken,
    isAuthenticated,
    login,
    logout,
    checkSession,
    bootstrapSession,
    clearLocalSession,
  }
})
