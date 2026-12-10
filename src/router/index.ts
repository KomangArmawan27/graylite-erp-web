import { createRouter, createWebHistory } from 'vue-router'
import { tokenStore } from '../api/tokenStore'
import AppShell from '../layouts/AppShell.vue'
import LoginView from '../features/auth/LoginView.vue'
import MenuView from '../features/menu/MenuView.vue'
import BrowserView from '../features/browser/BrowserView.vue'
import FormView from '../features/form/FormView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { title: 'Login' },
    },
    {
      path: '/',
      component: AppShell,
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'menu',
          component: MenuView,
          meta: { title: 'Menu' },
        },
        {
          path: 'b/:hdrId',
          name: 'browser',
          component: BrowserView,
          meta: { title: 'Browser' },
        },
        {
          path: 'f/:hdrId/new',
          name: 'form-new',
          component: FormView,
          meta: { title: 'New Record' },
        },
        {
          path: 'f/:hdrId/:recordId',
          name: 'form-record',
          component: FormView,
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

router.beforeEach((to, _from) => {
  const isAuthenticated = !!tokenStore.getAccessToken()
  if (to.meta.requiresAuth && !isAuthenticated) {
    return '/login'
  }
  if (to.path === '/login' && isAuthenticated) {
    return '/'
  }
})

export default router
