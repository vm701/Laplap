<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import PasswordChecklist from '@/components/auth/PasswordChecklist.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useDialog } from '@/composables/useDialog'
import { isCompleteSecurityCode, maskSecurityCode, SECURITY_CODE_MAX_LENGTH } from '@/lib/inputMask'
import { useAuthStore } from '@/stores/auth'
import { api, ApiError } from '@/utils/api'
import {
  confirmError,
  isValidPassword,
  normalizeUsername,
  USERNAME_LEGACY_MAX,
} from '@/utils/validation'

/** M0004 Reset password: username + security code + new password (no old password). */
const router = useRouter()
const dialog = useDialog()
const auth = useAuthStore()

const username = ref('')
const securityCode = ref('')
const password = ref('')
const confirm = ref('')
const error = ref<string | null>(null)
const submitting = ref(false)
const supportEmail = ref<string | null>(null)

onMounted(async () => {
  try {
    supportEmail.value = (await api.get<{ supportEmail: string }>('/meta')).supportEmail
  } catch {
    supportEmail.value = null
  }
})

const confirmMsg = computed(() => confirmError(password.value, confirm.value))
/** FIX-M0004-01: only code characters go in; upper case and hyphens come by themselves. */
function onCodeInput(event: Event) {
  const el = event.target as HTMLInputElement
  securityCode.value = maskSecurityCode(el.value)
  el.value = securityCode.value
}

const canSubmit = computed(
  () =>
    username.value.trim() !== '' &&
    isCompleteSecurityCode(securityCode.value) &&
    isValidPassword(password.value) &&
    confirm.value === password.value &&
    !submitting.value,
)

async function submit() {
  if (!canSubmit.value) return
  submitting.value = true
  error.value = null
  try {
    await api.post('/auth/password-reset', {
      username: normalizeUsername(username.value),
      securityCode: securityCode.value,
      newPassword: password.value,
    })
    // M0004-02: every session of this account was ended on the server.
    await auth.reload()
    dialog.toast('Your password has been reset. Sign in with your new password.', {
      variant: 'success',
      duration: 6000,
    })
    await router.push('/signin')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout
    title="Reset your password"
    subtitle="Use the security code you saved when you created your account."
  >
    <form class="form" novalidate @submit.prevent="submit">
      <Transition name="fade">
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      </Transition>

      <div class="field">
        <label class="field-label" for="reset-username">Username</label>
        <input
          id="reset-username"
          v-model="username"
          class="input"
          :maxlength="USERNAME_LEGACY_MAX"
          autocomplete="username"
          autocapitalize="off"
          spellcheck="false"
        />
      </div>

      <div class="field">
        <label class="field-label" for="reset-code">Security code</label>
        <input
          id="reset-code"
          :value="securityCode"
          class="input code"
          placeholder="XXX-XXXX-XXXXX-XXXXX"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          :maxlength="SECURITY_CODE_MAX_LENGTH"
          inputmode="text"
          @input="onCodeInput"
        />
      </div>

      <PasswordField
        id="reset-password"
        v-model="password"
        label="New password"
        autocomplete="new-password"
        describedby="reset-password-rules"
      >
        <PasswordChecklist id="reset-password-rules" :password="password" />
      </PasswordField>

      <PasswordField
        id="reset-confirm"
        v-model="confirm"
        no-paste
        label="Confirm new password"
        autocomplete="new-password"
        :invalid="confirmMsg !== null"
        describedby="reset-confirm-error"
      >
        <p v-if="confirmMsg" id="reset-confirm-error" class="field-error">{{ confirmMsg }}</p>
      </PasswordField>

      <button type="submit" class="btn btn-primary submit" :disabled="!canSubmit">
        {{ submitting ? 'Resetting…' : 'Reset password' }}
      </button>

      <p v-if="supportEmail" class="support">
        Lost your security code? Contact
        <a :href="`mailto:${supportEmail}`">{{ supportEmail }}</a>
      </p>
    </form>

    <template #footer>
      Remembered it? <RouterLink to="/signin">Back to sign in</RouterLink>
    </template>
  </AuthLayout>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-5);
}
.code {
  font-family: var(--font-mono);
  letter-spacing: 0.06em;
}
.submit {
  height: 46px;
}
.support {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface-sunken);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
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
