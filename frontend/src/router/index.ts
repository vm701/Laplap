import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { resolveAuthRedirect } from '@/utils/redirect'

declare module 'vue-router' {
  interface RouteMeta {
    /** `/app/**`: signed-in users only (6장). */
    requiresAuth?: boolean
    /** `/signin`, `/signup`: signed-in users are sent to the app. */
    guestOnly?: boolean
  }
}

/**
 * Route map (REQUIREMENTS 6장). Screens are filled in by their milestones; the rest are placeholders.
 */
const routes: RouteRecordRaw[] = [
  { path: '/', name: 'landing', component: () => import('@/views/LandingView.vue') },
  {
    path: '/signin',
    name: 'signin',
    component: () => import('@/views/auth/SignInView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/signup',
    name: 'signup',
    component: () => import('@/views/auth/SignUpView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/views/auth/ResetPasswordView.vue'),
  },
  {
    // 8.1: app screens share the sidebar layout.
    path: '/app',
    component: () => import('@/components/app/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/app/laps/new' },
      {
        path: 'laps/new',
        name: 'lap-new',
        meta: { requiresAuth: true },
        component: () => import('@/views/app/LapEditorView.vue'),
      },
      {
        path: 'laps/:lapId(\\d+)',
        name: 'lap-edit',
        meta: { requiresAuth: true },
        component: () => import('@/views/app/LapEditorView.vue'),
      },
      {
        path: 'community',
        name: 'community',
        meta: { requiresAuth: true },
        component: () => import('@/views/app/CommunityView.vue'),
      },
    ],
  },
  {
    path: '/app/laps/:lapId(\\d+)/play',
    name: 'lap-play',
    meta: { requiresAuth: true },
    // M0006-01: covers the whole app, outside the sidebar layout.
    component: () => import('@/views/app/PlayView.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
  },
]

if (import.meta.env.DEV) {
  // Development-only showcase of design tokens, dialogs and the modal stack.
  routes.unshift({
    path: '/_ui',
    name: 'ui-kit',
    component: () => import('@/views/dev/UiKitView.vue'),
  })
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: (to, _from, saved) => {
    if (saved) return saved
    // M0001-02: landing sections (#features) scroll smoothly to just below the sticky header — exactly its height,
    // so nothing of the section above shows between them.
    if (to.hash) {
      const header = document.querySelector<HTMLElement>('[data-sticky-header]')
      return { el: to.hash, top: header?.offsetHeight ?? 0, behavior: 'smooth' }
    }
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.ensureLoaded()
  return resolveAuthRedirect(to, auth.signedIn)
})
