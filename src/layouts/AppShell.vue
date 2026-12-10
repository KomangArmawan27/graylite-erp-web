<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { Menu, LogOut, ArrowLeft, Home, Search } from '@lucide/vue'
import Toast from '../components/ui/Toast.vue'
import Button from '../components/ui/Button.vue'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const uiStore = useUiStore()

const isMobileMenuOpen = ref(false)

function goBack() {
  router.back()
}

async function handleLogout() {
  await authStore.logout()
  router.push('/login')
}
</script>

<template>
  <div class="min-h-[100dvh] flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
    <!-- Top Bar -->
    <header class="sticky top-0 z-40 flex items-center justify-between px-4 h-14 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 pt-safe">
      <div class="flex items-center gap-3">
        <button
          v-if="route.path !== '/'"
          @click="goBack"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Go back"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <button
          v-else
          @click="isMobileMenuOpen = !isMobileMenuOpen"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center sm:hidden"
          aria-label="Open menu"
        >
          <Menu class="w-5 h-5" />
        </button>
        <h1 class="text-base font-semibold truncate">{{ route.meta.title || 'Graylite ERP' }}</h1>
      </div>

      <div class="flex items-center gap-2">
        <router-link
          to="/"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Home"
        >
          <Home class="w-5 h-5" />
        </router-link>
        <button
          @click="handleLogout"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Logout"
        >
          <LogOut class="w-5 h-5" />
        </button>
      </div>
    </header>

    <!-- Main Content Area -->
    <div class="flex-1 flex overflow-hidden">
      <!-- Sidebar for Desktop/Tablet -->
      <aside class="hidden sm:flex flex-col w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 p-4">
        <div class="font-bold text-lg text-brand-600 mb-6 px-2">Graylite ERP</div>
        <nav class="space-y-1">
          <router-link
            to="/"
            class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px]"
            :class="route.path === '/' ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'"
          >
            <Home class="w-5 h-5" />
            <span>Menu & Screens</span>
          </router-link>
        </nav>
      </aside>

      <!-- Content -->
      <main class="flex-1 overflow-y-auto pb-safe">
        <router-view />
      </main>
    </div>

    <Toast />
  </div>
</template>
