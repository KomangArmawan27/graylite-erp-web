import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import './styles.css'

import App from './App.vue'
import router from './router'
import { queryClient } from './api/queryClient'
import { setUnauthorizedHandler } from './api/client'
import { useAuthStore } from './stores/auth'
import { initTheme } from './composables/useTheme'

async function bootstrap() {
  initTheme()
  if (typeof window !== 'undefined' && import.meta.env.VITE_USE_MOCKS === 'true') {
    try {
      const { worker } = await import('./mocks/browser')
      await worker.start({ onUnhandledRequest: 'bypass' })
    } catch (e) {
      console.error('Failed to start MSW worker', e)
    }
  }

  const app = createApp(App)
  const pinia = createPinia()

  app.use(pinia)
  app.use(VueQueryPlugin, { queryClient })
  app.use(router)

  const authStore = useAuthStore(pinia)
  setUnauthorizedHandler(() => {
    authStore.clearLocalSession()
    if (router.currentRoute.value.path !== '/login') {
      void router.push('/login')
    }
  })

  app.mount('#app')
}

void bootstrap()
