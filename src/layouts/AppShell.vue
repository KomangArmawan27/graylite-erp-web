<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { Menu, LogOut, ArrowLeft, Home } from '@lucide/vue'
import Toast from '../components/ui/Toast.vue'
import Sidebar from '../components/sidebar/Sidebar.vue'
import BottomSheet from '../components/ui/BottomSheet.vue'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const uiStore = useUiStore()

const isMobileMenuOpen = ref(false)
const isCollapsed = ref(false)

onMounted(() => {
  const savedCollapse = localStorage.getItem('graylite_sidebar_collapsed')
  if (savedCollapse) {
    isCollapsed.value = savedCollapse === 'true'
  }

  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

function handleKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    toggleCollapse()
  }
}

function toggleCollapse() {
  isCollapsed.value = !isCollapsed.value
  localStorage.setItem('graylite_sidebar_collapsed', String(isCollapsed.value))
}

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
          @click="isMobileMenuOpen = true"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center lg:hidden"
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
      <!-- Desktop Sidebar -->
      <aside
        class="hidden lg:block transition-all duration-300 flex-shrink-0"
        :class="isCollapsed ? 'w-16' : 'w-72'"
      >
        <Sidebar :isCollapsed="isCollapsed" @toggle-collapse="toggleCollapse" />
      </aside>

      <!-- Mobile/Tablet Drawer -->
      <BottomSheet :isOpen="isMobileMenuOpen" title="Navigation Menu" @close="isMobileMenuOpen = false">
        <div class="h-[75dvh]">
          <Sidebar :isCollapsed="false" isMobileDrawer @close-mobile="isMobileMenuOpen = false" />
        </div>
      </BottomSheet>

      <!-- Content -->
      <main class="flex-1 overflow-y-auto pb-safe">
        <router-view />
      </main>
    </div>

    <Toast />
  </div>
</template>
