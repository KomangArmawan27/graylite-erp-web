<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Dialog, DialogPanel, TransitionRoot, TransitionChild } from '@headlessui/vue'
import { useAuthStore } from '../stores/auth'
import { useTheme } from '../composables/useTheme'
import { Menu, LogOut, ArrowLeft, Home, X, Sun, Moon } from '@lucide/vue'
import Toast from '../components/ui/Toast.vue'
import Sidebar from '../components/sidebar/Sidebar.vue'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { isDark, toggleTheme } = useTheme()

const isMobileMenuOpen = ref(false)
const isCollapsed = ref(false)

const userId = computed(() => String(authStore.user?.id ?? 'anon'))
const collapseStorageKey = computed(() => `sidebar.collapsed.${userId.value}`)

function loadCollapseState() {
  if (typeof localStorage === 'undefined') return
  const saved = localStorage.getItem(collapseStorageKey.value)
  isCollapsed.value = saved === 'true'
}

watch(userId, loadCollapseState, { immediate: true })

watch(
  () => route.fullPath,
  () => {
    isMobileMenuOpen.value = false
  }
)

onMounted(() => {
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
  setCollapsed(!isCollapsed.value)
}

function setCollapsed(val: boolean) {
  isCollapsed.value = val
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(collapseStorageKey.value, String(val))
  }
}

function goBack() {
  router.back()
}

async function handleLogout() {
  await authStore.logout()
  void router.push('/login')
}
</script>

<template>
  <div class="min-h-[100dvh] flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
    <!-- Top Bar -->
    <header class="sticky top-0 z-40 flex items-center justify-between px-4 h-14 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 pt-safe">
      <div class="flex items-center gap-2 min-w-0">
        <button
          v-if="route.path !== '/'"
          type="button"
          @click="goBack"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
          aria-label="Go back"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <button
          type="button"
          @click="isMobileMenuOpen = true"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0 lg:hidden"
          aria-label="Open menu"
        >
          <Menu class="w-5 h-5" />
        </button>
        <h1 class="text-base font-semibold truncate">{{ route.meta.title || 'Graylite ERP' }}</h1>
      </div>

      <div class="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          @click="toggleTheme"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          :title="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          :aria-label="isDark ? 'Switch to light mode' : 'Switch to dark mode'"
          :aria-pressed="isDark"
        >
          <Sun v-if="isDark" class="w-5 h-5" />
          <Moon v-else class="w-5 h-5" />
        </button>
        <router-link
          to="/"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Home"
          aria-label="Home"
        >
          <Home class="w-5 h-5" />
        </router-link>
        <button
          type="button"
          @click="handleLogout"
          class="p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Logout"
          aria-label="Logout"
        >
          <LogOut class="w-5 h-5" />
        </button>
      </div>
    </header>

    <!-- Main Content Area -->
    <div class="flex-1 flex overflow-hidden">
      <!-- Desktop Persistent Sidebar (280px expanded / 64px rail) -->
      <aside
        class="hidden lg:block transition-all duration-200 flex-shrink-0"
        :class="isCollapsed ? 'w-16' : 'w-[280px]'"
      >
        <Sidebar
          :isCollapsed="isCollapsed"
          @toggle-collapse="toggleCollapse"
          @expand-sidebar="setCollapsed(false)"
        />
      </aside>

      <!-- Mobile / Tablet Overlay Drawer (focus trap, Escape & backdrop close via Headless UI Dialog) -->
      <TransitionRoot appear :show="isMobileMenuOpen" as="template">
        <Dialog as="div" class="relative z-50 lg:hidden" @close="isMobileMenuOpen = false">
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

          <div class="fixed inset-0 flex">
            <TransitionChild
              as="template"
              enter="duration-200 ease-out"
              enter-from="-translate-x-full"
              enter-to="translate-x-0"
              leave="duration-150 ease-in"
              leave-from="translate-x-0"
              leave-to="-translate-x-full"
            >
              <DialogPanel class="relative w-[85vw] max-w-[320px] h-[100dvh] bg-white dark:bg-gray-900 shadow-xl flex flex-col pt-safe pb-safe">
                <button
                  type="button"
                  @click="isMobileMenuOpen = false"
                  class="absolute top-2 right-2 z-10 p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-label="Close menu"
                >
                  <X class="w-5 h-5" />
                </button>
                <div class="flex-1 min-h-0">
                  <Sidebar
                    :isCollapsed="false"
                    isMobileDrawer
                    @close-mobile="isMobileMenuOpen = false"
                  />
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </Dialog>
      </TransitionRoot>

      <!-- Content -->
      <main class="flex-1 overflow-y-auto overflow-x-hidden pb-safe">
        <router-view />
      </main>
    </div>

    <Toast />
  </div>
</template>
