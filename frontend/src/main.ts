import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import { onUnauthorized } from './utils/api'
import './styles/base.css'

const app = createApp(App).use(createPinia()).use(router)

// The session ended elsewhere (sign-out, password reset on another device): back to sign-in.
onUnauthorized(() => {
  useAuthStore().markSignedOut()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    void router.replace({ path: '/signin', query: { redirect: current.fullPath } })
  }
})

app.mount('#app')
