import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('../features/auth/LoginView.vue'),
      meta: { title: 'Login' },
    },
    {
      path: '/',
      component: () => import('../layouts/AppShell.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'menu',
          component: () => import('../features/menu/MenuView.vue'),
          meta: { title: 'Menu' },
        },
        {
          path: 'b/:hdrId',
          name: 'browser',
          component: () => import('../features/browser/BrowserView.vue'),
          meta: { title: 'Browser' },
        },
        {
          path: 'g/:hdrId',
          name: 'grid',
          component: () => import('../features/grid/GridPage.vue'),
          meta: { title: 'Grid' },
        },
        {
          path: 'f/:hdrId/new',
          name: 'form-new',
          component: () => import('../features/form/FormView.vue'),
          meta: { title: 'New Record' },
        },
        {
          path: 'f/:hdrId/:recordId',
          name: 'form-record',
          component: () => import('../features/form/FormView.vue'),
          meta: { title: 'Record' },
        },
        {
          path: 'admin',
          name: 'admin',
          component: () => import('../features/admin/AdminPage.vue'),
          meta: { title: 'Admin Diagnostics', requiresAdmin: true },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()
  const isAuthenticated = authStore.isAuthenticated || (await authStore.bootstrapSession())

  if (to.meta.requiresAuth && !isAuthenticated) {
    return '/login'
  }
  if (to.path === '/login' && isAuthenticated) {
    return '/'
  }
  if (to.meta.requiresAdmin) {
    const isAdmin = authStore.user?.roles?.some((r) => r.toLowerCase() === 'admin') ?? false
    if (!isAdmin) {
      return '/'
    }
  }
})

export default router
