<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/** Screens that arrive in later milestones. Shows the signed-in user so M2 can be tried end to end. */
defineProps<{ title: string; milestone: string }>()
const auth = useAuthStore()
const router = useRouter()

async function signOut() {
  await auth.signOut()
  await router.replace('/signin')
}
</script>

<template>
  <main class="placeholder">
    <RouterLink to="/" class="logo">Laplap</RouterLink>
    <h1>{{ title }}</h1>
    <p>This screen arrives in milestone {{ milestone }}.</p>
    <div v-if="auth.user" class="session">
      <span>
        Signed in as <strong>{{ auth.user.username }}</strong>
      </span>
      <button type="button" class="btn btn-secondary" @click="signOut">Sign out</button>
    </div>
  </main>
</template>

<style scoped>
.placeholder {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--space-3);
  min-height: 100vh;
  text-align: center;
}
.logo {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-lg);
}
h1 {
  font-size: var(--font-size-2xl);
}
p {
  color: var(--color-text-muted);
}
.session {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-4);
}
</style>
