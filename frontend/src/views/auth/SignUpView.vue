<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import PasswordChecklist from '@/components/auth/PasswordChecklist.vue'
import PasswordField from '@/components/auth/PasswordField.vue'
import { useDialog } from '@/composables/useDialog'
import { useAuthStore } from '@/stores/auth'
import { api, ApiError } from '@/utils/api'
import { HOME_AFTER_SIGN_IN } from '@/utils/redirect'
import {
  confirmError,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  USERNAME_HINT,
  USERNAME_MAX,
  usernameError,
} from '@/utils/validation'

/** M0003 Sign up. */
const auth = useAuthStore()
const router = useRouter()
const dialog = useDialog()

const username = ref('')
const password = ref('')
const confirm = ref('')
const saved = ref(false)
const formError = ref<string | null>(null)
const submitting = ref(false)

// --- M0003-02 username check: only a checked name can be used; editing it requires a new check.
type Availability = 'idle' | 'checking' | 'available' | 'taken'
const availability = ref<Availability>('idle')
const checkedUsername = ref<string | null>(null)
const checkError = ref<string | null>(null)

watch(username, (value) => {
  const normalized = normalizeUsername(value)
  if (normalized !== value) username.value = normalized
  if (normalized !== checkedUsername.value) {
    availability.value = 'idle'
    checkedUsername.value = null
  }
  checkError.value = null
})

const nameError = computed(() => usernameError(username.value))

async function checkUsername() {
  const name = username.value
  if (!isValidUsername(name) || availability.value === 'checking') return
  availability.value = 'checking'
  checkError.value = null
  try {
    const result = await api.get<{ available: boolean }>('/auth/username-availability', {
      query: { username: name },
    })
    if (username.value !== name) return // edited while waiting
    checkedUsername.value = name
    availability.value = result.available ? 'available' : 'taken'
  } catch (e) {
    availability.value = 'idle'
    checkError.value = e instanceof ApiError ? e.message : 'Could not check this username.'
  }
}

// --- M0003-04 security code
const securityCode = ref<string | null>(null)
const codeError = ref<string | null>(null)

async function loadSecurityCode() {
  codeError.value = null
  try {
    securityCode.value = (await api.get<{ code: string }>('/auth/security-code')).code
  } catch (e) {
    codeError.value = e instanceof ApiError ? e.message : 'Could not load your security code.'
  }
}
onMounted(loadSecurityCode)

async function copyCode() {
  if (!securityCode.value) return
  try {
    await navigator.clipboard.writeText(securityCode.value)
    dialog.toast('Security code copied', { variant: 'success' })
  } catch {
    dialog.toast('Could not copy. Select the code and copy it by hand.', { variant: 'error' })
  }
}

function downloadCode() {
  if (!securityCode.value) return
  const text = [
    'Laplap security code',
    '',
    securityCode.value,
    '',
    username.value ? `Username: ${username.value}` : '',
    'This code is the only way to reset your password. Keep it somewhere safe.',
    '',
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'laplap-security-code.txt'
  link.click()
  URL.revokeObjectURL(url)
}

// --- submit
const passwordOk = computed(() => isValidPassword(password.value))
const confirmMsg = computed(() => confirmError(password.value, confirm.value))
const canSubmit = computed(
  () =>
    availability.value === 'available' &&
    checkedUsername.value === username.value &&
    passwordOk.value &&
    confirm.value === password.value &&
    securityCode.value !== null &&
    saved.value &&
    !submitting.value,
)

async function submit() {
  if (!canSubmit.value) return
  submitting.value = true
  formError.value = null
  try {
    await auth.signUp(username.value, password.value)
    dialog.toast(`Welcome to Laplap, ${username.value}!`, { variant: 'success' })
    await router.replace(HOME_AFTER_SIGN_IN) // M0003-05
  } catch (e) {
    if (e instanceof ApiError && e.code === 'USERNAME_TAKEN') {
      // Someone took it between the check and now (M0003-02).
      availability.value = 'taken'
    } else if (e instanceof ApiError && e.code === 'SECURITY_CODE_EXPIRED') {
      saved.value = false
      await loadSecurityCode()
      await dialog.alert(
        'Your session expired, so here is a new security code. Please save it before you continue.',
        { title: 'New security code' },
      )
    } else {
      formError.value =
        e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <AuthLayout title="Create your account">
    <form class="form" novalidate autocomplete="off" @submit.prevent="submit">
      <Transition name="fade">
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      </Transition>

      <div class="field">
        <label class="field-label" for="signup-username">Username</label>
        <div class="row">
          <input
            id="signup-username"
            v-model="username"
            class="input"
            name="laplap-new-username"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :maxlength="USERNAME_MAX"
            :aria-invalid="nameError || availability === 'taken' ? 'true' : undefined"
            aria-describedby="signup-username-status"
            @keydown.enter.prevent="checkUsername"
          />
          <button
            type="button"
            class="btn btn-secondary check"
            data-test="check-username"
            :disabled="!isValidUsername(username) || availability === 'checking'"
            @click="checkUsername"
          >
            {{ availability === 'checking' ? 'Checking…' : 'Check availability' }}
          </button>
        </div>
        <p id="signup-username-status" aria-live="polite">
          <span v-if="nameError" class="field-error">{{ nameError }}</span>
          <span v-else-if="checkError" class="field-error">{{ checkError }}</span>
          <span v-else-if="availability === 'available'" class="field-success">
            ✓ This username is available.
          </span>
          <span v-else-if="availability === 'taken'" class="field-error">
            This username is already taken.
          </span>
          <span v-else-if="username" class="field-hint">Check availability to continue.</span>
          <span v-else class="field-hint">{{ USERNAME_HINT }}</span>
        </p>
      </div>

      <PasswordField
        id="signup-password"
        v-model="password"
        label="Password"
        autocomplete="new-password"
        no-manager
        describedby="signup-password-rules"
      >
        <PasswordChecklist id="signup-password-rules" :password="password" />
      </PasswordField>

      <PasswordField
        id="signup-confirm"
        v-model="confirm"
        no-paste
        label="Confirm password"
        autocomplete="new-password"
        no-manager
        :invalid="confirmMsg !== null"
        describedby="signup-confirm-error"
      >
        <!-- FIX-M0003-03: the line is always there, so the message appearing never changes the page height. -->
        <p id="signup-confirm-error" class="field-error reserved" aria-live="polite">{{ confirmMsg ?? '' }}</p>
      </PasswordField>

      <section class="code-card" aria-labelledby="code-title">
        <div class="code-head">
          <h2 id="code-title" class="code-title">Your security code</h2>
          <div class="code-actions">
            <button
              type="button"
              class="btn btn-ghost small"
              :disabled="!securityCode"
              @click="copyCode"
            >
              Copy
            </button>
            <button
              type="button"
              class="btn btn-ghost small"
              :disabled="!securityCode"
              @click="downloadCode"
            >
              Download .txt
            </button>
          </div>
        </div>
        <p v-if="securityCode" class="code" data-test="security-code">{{ securityCode }}</p>
        <p v-else-if="codeError" class="field-error">
          {{ codeError }}
          <button type="button" class="link" @click="loadSecurityCode">Try again</button>
        </p>
        <p v-else class="code skeleton" aria-label="Loading security code">&nbsp;</p>
        <p class="warning" role="note">
          <strong>This code is the only way to reset your password.</strong>
          You won't be able to see it again, so save it somewhere safe now.
        </p>
        <label class="checkbox">
          <input v-model="saved" type="checkbox" data-test="saved" :disabled="!securityCode" />
          <span>I have saved my security code</span>
        </label>
      </section>

      <button
        type="submit"
        class="btn btn-primary submit"
        data-test="submit"
        :disabled="!canSubmit"
      >
        {{ submitting ? 'Creating account…' : 'Create account' }}
      </button>
    </form>

    <template #footer>
      Already have an account? <RouterLink to="/signin">Sign in</RouterLink>
    </template>
  </AuthLayout>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--space-5);
}
.row {
  display: flex;
  gap: var(--space-2);
}
/* FIX-M0003-05 / FIX-M0003-06: one width for every label ("Checking…" included) and a brand tint. */
.check {
  flex: none;
  width: 10.5rem;
  height: 44px;
  justify-content: center;
  background: var(--color-primary-soft);
  border-color: color-mix(in srgb, var(--color-primary) 25%, transparent);
  color: var(--color-primary);
  font-weight: var(--font-weight-semibold);
}
.check:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-primary) 16%, var(--color-surface));
}
.reserved {
  min-height: 1.5em;
}
.code-card {
  display: grid;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--color-warning);
  border-radius: var(--radius-lg);
  background: var(--color-warning-soft);
}
.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}
.code-title {
  font-size: var(--font-size-md);
}
.code-actions {
  display: flex;
  gap: var(--space-1);
}
.small {
  height: 32px;
  padding: 0 var(--space-3);
  font-size: var(--font-size-sm);
}
.code {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-family: var(--font-mono);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.08em;
  text-align: center;
  word-break: break-all;
  user-select: all;
}
.skeleton {
  background: linear-gradient(
    90deg,
    var(--color-surface-sunken),
    var(--color-surface),
    var(--color-surface-sunken)
  );
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
.warning {
  font-size: var(--font-size-sm);
  color: var(--color-gray-700);
}
.link {
  border: 0;
  background: none;
  color: var(--color-primary);
  cursor: pointer;
  padding: 0;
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
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
</style>
