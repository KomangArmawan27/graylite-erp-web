import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { login as apiLogin, logout as apiLogout, getCurrentUser } from '../api/endpoints/auth'
import { tokenStore } from '../api/tokenStore'
import type { LoginRequest } from '../api/schemas/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<any>(null)
  const isAuthenticated = computed(() => !!tokenStore.getAccessToken())

  async function login(credentials: LoginRequest) {
    const res = await apiLogin(credentials)
    tokenStore.setAccessToken(res.accessToken)
    if (res.refreshToken) {
      tokenStore.setRefreshToken(res.refreshToken)
    }
    user.value = res.user
  }

  async function logout() {
    try {
      await apiLogout()
    } catch {}
    tokenStore.clear()
    user.value = null
  }

  async function checkSession() {
    if (!tokenStore.getAccessToken()) return
    try {
      const u = await getCurrentUser()
      user.value = u
    } catch {
      tokenStore.clear()
      user.value = null
    }
  }

  return {
    user,
    isAuthenticated,
    login,
    logout,
    checkSession,
  }
})
