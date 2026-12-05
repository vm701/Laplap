import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { installAccountReset } from './stores/accountReset'
import { useAuthStore } from './stores/auth'
import { onUnauthorized } from './utils/api'
import './styles/base.css'

const app = createApp(App).use(createPinia()).use(router)

// FIX2-02: whenever the signed-in user changes, nothing of the previous account stays.
installAccountReset()

// The session ended (it expired, FIX-COM-02, or a sign-out / password reset on another device): back to
// sign-in, and back to the same page afterwards.
function sessionEnded() {
  useAuthStore().markSignedOut()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    void router.replace({ path: '/signin', query: { redirect: current.fullPath } })
  }
}
onUnauthorized(sessionEnded)

app.mount('#app')

// FIX-COM-02: notice an expired sign-in even while the user only reads or types (no requests).
const SESSION_CHECK_MS = 5 * 60 * 1000
async function checkSession() {
  const auth = useAuthStore()
  if (auth.user && !(await auth.checkSession()) && auth.user) sessionEnded()
}
setInterval(() => void checkSession(), SESSION_CHECK_MS)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void checkSession()
})
