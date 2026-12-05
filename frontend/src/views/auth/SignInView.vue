<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/utils/api'
import { HOME_AFTER_SIGN_IN, safeRedirect } from '@/utils/redirect'
import { USERNAME_LEGACY_MAX } from '@/utils/validation'

/** M0002 Sign in. */
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const username = ref('')
const password = ref('')
const error = ref<string | null>(null)
const submitting = ref(false)

async function submit() {
  if (submitting.value) return
  if (!username.value.trim() || !password.value) {
    error.value = 'Enter your username and password.'
    return
  }
  submitting.value = true
  error.value = null
  try {
    await auth.signIn(username.value.trim(), password.value)
    // M0002-02: back to where they wanted to go, otherwise the editor.
    await router.replace(safeRedirect(route.query.redirect) ?? HOME_AFTER_SIGN_IN)
  } catch (e) {
    // SEC-05: the server message never says which value was wrong.
    error.value = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'
    password.value = ''
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="Welcome back" subtitle="Sign in to pick up where you left off.">
    <form class="form" novalidate @submit.prevent="submit">
      <Transition name="fade">
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      </Transition>

      <div class="field">
        <label class="field-label" for="signin-username">Username</label>
        <input
          id="signin-username"
          v-model="username"
          class="input"
          autocomplete="username"
          :maxlength="USERNAME_LEGACY_MAX"
          autocapitalize="off"
          spellcheck="false"
          autofocus
        />
      </div>

      <PasswordField id="signin-password" v-model="password" label="Password" autocomplete="current-password">
        <RouterLink to="/reset-password" class="forgot">Forgot password?</RouterLink>
      </PasswordField>

      <button type="submit" class="btn btn-primary submit" :disabled="submitting">
        {{ submitting ? 'Signing in…' : 'Sign in' }}
      </button>
    </form>

    <template #footer>
      New to Laplap? <RouterLink to="/signup">Create new account</RouterLink>
    </template>
  </AuthLayout>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-5);
}
.forgot {
  justify-self: end;
  font-size: var(--font-size-sm);
}
.submit {
  height: 46px;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
