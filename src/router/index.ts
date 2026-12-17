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
})

export default router
