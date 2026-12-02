import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

/**
 * Route map (REQUIREMENTS 6장). Screens are filled in by later milestones; M1 only provides the
 * skeleton. Auth guards (/app/** requires sign-in) are added in M2.
 */
const routes: RouteRecordRaw[] = [
  { path: '/', name: 'landing', component: () => import('@/views/LandingView.vue') },
  {
    path: '/signin',
    name: 'signin',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Sign in', milestone: 'M2' },
  },
  {
    path: '/signup',
    name: 'signup',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Create account', milestone: 'M2' },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Reset password', milestone: 'M2' },
  },
  { path: '/app', redirect: '/app/laps/new' },
  {
    path: '/app/laps/new',
    name: 'lap-new',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Lap editor', milestone: 'M3' },
  },
  {
    path: '/app/laps/:lapId(\\d+)',
    name: 'lap-edit',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Lap editor', milestone: 'M3' },
  },
  {
    path: '/app/laps/:lapId(\\d+)/play',
    name: 'lap-play',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Play', milestone: 'M4' },
  },
  {
    path: '/app/community',
    name: 'community',
    component: () => import('@/views/PlaceholderView.vue'),
    props: { title: 'Community', milestone: 'M5' },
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
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
