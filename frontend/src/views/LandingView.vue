<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import AppLogo from '@/components/brand/AppLogo.vue'
import LapDemo from '@/components/landing/LapDemo.vue'
import { useDialog } from '@/composables/useDialog'
import { useAuthStore } from '@/stores/auth'
import { HOME_AFTER_SIGN_IN } from '@/utils/redirect'

/** M0001 Landing: hero and features (the About section was removed, FIX-M0001-06). */
const auth = useAuthStore()
const route = useRoute()
const dialog = useDialog()
const signingOut = ref(false)

/** FIX-M0001-08: signed-in visitors can sign out here too. */
async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await auth.signOut()
    dialog.toast('Signed out.', { variant: 'success' })
  } finally {
    signingOut.value = false
  }
}

/** M0001-01: logo and Home always bring you back to the top of the landing page. */
function goTop(event: MouseEvent) {
  if (route.path === '/' && !route.hash) {
    event.preventDefault()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

// FIX-M0001-05: short, concrete copy that explains what a lap is and what you do with it.
const features = [
  {
    icon: 'timer',
    title: 'A time limit for every item',
    text: 'Split a talk, an interview or your day into items. Each one gets its own time, sub-items too.',
  },
  {
    icon: 'play',
    title: 'Play it against the clock',
    text: 'One item at a time, with a countdown. Mark it ✓ done or ✕ missed and move on.',
  },
  {
    icon: 'history',
    title: 'Every run is kept',
    text: 'See planned and actual time for each item, run after run.',
  },
  {
    icon: 'share',
    title: 'Laps from other people',
    text: 'Publish your laps to the Community. Like, comment, or download one and make it yours.',
  },
  {
    icon: 'grid',
    title: 'One lap, many uses',
    text: 'Interview answers, presentations, study sessions, workouts, daily routines.',
  },
] as const

const steps = [
  { name: 'Build', text: 'List your items and give each one a time' },
  { name: 'Play', text: 'Go item by item while the clock counts down' },
  { name: 'Review', text: 'See what you finished and how long it took' },
  { name: 'Share', text: 'Publish your lap or download someone else’s' },
]
</script>

<template>
  <div class="landing">
    <header class="nav">
      <div class="nav-inner">
        <RouterLink to="/" class="logo" aria-label="Laplap home" @click="goTop"><AppLogo :size="26" /></RouterLink>
        <nav class="nav-links" aria-label="Main">
          <RouterLink to="/" @click="goTop">Home</RouterLink>
          <RouterLink :to="{ path: '/', hash: '#features' }">Features</RouterLink>
        </nav>
        <div class="nav-actions">
          <template v-if="auth.signedIn">
            <button type="button" class="btn btn-ghost small" :disabled="signingOut" @click="signOut">
              Sign out
            </button>
            <RouterLink :to="HOME_AFTER_SIGN_IN" class="btn btn-primary small">Open app</RouterLink>
          </template>
          <template v-else>
            <RouterLink to="/signin" class="btn btn-ghost small">Sign in</RouterLink>
            <RouterLink to="/signup" class="btn btn-primary small">Sign up</RouterLink>
          </template>
        </div>
      </div>
    </header>

    <main>
      <section class="hero">
        <!-- FIX-M0001-01: a quiet drawing of lap rings and clock ticks behind the hero. -->
        <svg class="hero-art" viewBox="0 0 800 520" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke-linecap="round">
            <circle cx="620" cy="250" r="230" class="art-ring" />
            <circle cx="620" cy="250" r="170" class="art-ring" />
            <circle cx="620" cy="250" r="230" class="art-ticks" />
            <path d="M620 20a230 230 0 0 1 199 115" class="art-lap" />
            <circle cx="90" cy="430" r="120" class="art-ring" />
            <path d="M90 310a120 120 0 0 1 104 60" class="art-lap" />
          </g>
        </svg>
        <div class="hero-copy">
          <p class="eyebrow">Time-boxed practice, made visible</p>
          <h1 class="hero-title">Know your <span class="accent">time.</span></h1>
          <p class="hero-sub">
            <span>Turn what you need to do into a lap.</span>
            <span>Press play, beat the clock item by item,</span>
            <span>and see how long it really took.</span>
          </p>
          <div class="hero-actions">
            <RouterLink v-if="auth.signedIn" :to="HOME_AFTER_SIGN_IN" class="btn btn-primary big">
              Open app
            </RouterLink>
            <template v-else>
              <RouterLink to="/signup" class="btn btn-primary big"
                >Get started — it's free</RouterLink
              >
              <RouterLink to="/signin" class="btn btn-secondary big">Sign in</RouterLink>
            </template>
          </div>
        </div>
        <div class="hero-demo">
          <LapDemo />
        </div>
      </section>

      <div class="features-band">
      <section id="features" class="section features-section">
        <h2 class="section-title">How a lap works</h2>
        <p class="section-sub">Build it once, play it as often as you like.</p>
        <ol class="steps">
          <li v-for="(step, i) in steps" :key="step.name">
            <span class="step-no">{{ i + 1 }}</span>
            <span class="step-name">{{ step.name }}</span>
            <span class="step-text">{{ step.text }}</span>
          </li>
        </ol>
        <div class="features">
          <article v-for="f in features" :key="f.title" class="feature">
            <span class="feature-icon" aria-hidden="true">
              <svg v-if="f.icon === 'timer'" viewBox="0 0 24 24">
                <circle cx="12" cy="13" r="8" />
                <path d="M12 9v4l2.5 2.5M9 2h6" />
              </svg>
              <svg v-else-if="f.icon === 'play'" viewBox="0 0 24 24">
                <path d="M7 4.5v15l12-7.5z" />
              </svg>
              <svg v-else-if="f.icon === 'history'" viewBox="0 0 24 24">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5M12 7v5l3 2" />
              </svg>
              <svg v-else-if="f.icon === 'share'" viewBox="0 0 24 24">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
              <svg v-else viewBox="0 0 24 24">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </span>
            <h3 class="feature-title">{{ f.title }}</h3>
            <p class="feature-text">{{ f.text }}</p>
          </article>
        </div>
      </section>
      </div>
    </main>

    <footer class="footer">
      <span>© Laplap</span>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  min-height: 100vh;
  background:
    radial-gradient(60rem 30rem at 85% -10%, var(--color-brand-100), transparent 70%),
    radial-gradient(40rem 24rem at -10% 30%, var(--color-brand-50), transparent 70%),
    var(--color-bg);
}
/* FIX-M0001-01: a white bar that stands apart from the page background. */
.nav {
  position: sticky;
  top: 0;
  z-index: var(--z-sidebar);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  box-shadow: var(--shadow-xs);
}
.nav-inner {
  display: flex;
  align-items: center;
  gap: var(--space-6);
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-4) var(--space-6);
}
.logo {
  display: inline-flex;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.02em;
  color: var(--color-text);
}
.nav-links {
  display: flex;
  gap: var(--space-5);
  margin-right: auto;
}
.nav-links a {
  color: var(--color-text-muted);
  font-weight: var(--font-weight-medium);
  transition: color var(--duration-fast) var(--ease-standard);
}
.nav-links a:hover {
  color: var(--color-text);
}
.nav-actions {
  display: flex;
  gap: var(--space-2);
}
.small {
  height: 36px;
  padding: 0 var(--space-4);
}
.big {
  height: 48px;
  padding: 0 var(--space-6);
  font-size: var(--font-size-md);
}
.hero {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  align-items: center;
  gap: var(--space-12);
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-16) var(--space-6);
}
.hero-art {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
}
.art-ring {
  stroke: var(--color-brand-200);
  stroke-width: 1.5;
  opacity: 0.6;
}
.art-ticks {
  stroke: var(--color-brand-300);
  stroke-width: 10;
  stroke-dasharray: 2 22.08;
  opacity: 0.35;
}
.art-lap {
  stroke: var(--color-brand-400);
  stroke-width: 4;
  opacity: 0.45;
}
.hero-copy {
  display: grid;
  gap: var(--space-6);
  animation: rise var(--duration-slow) var(--ease-emphasized) both;
}
.eyebrow {
  justify-self: start;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}
.hero-title {
  font-size: var(--font-size-display);
  line-height: var(--line-height-tight);
  letter-spacing: -0.04em;
}
.accent {
  background: linear-gradient(90deg, var(--color-brand-500), var(--color-brand-300));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
/* FIX-M0001-02: three short lines instead of one long sentence. */
.hero-sub {
  display: grid;
  gap: 2px;
  max-width: 34rem;
  font-size: var(--font-size-lg);
  color: var(--color-text-muted);
}
.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
.hero-demo {
  display: flex;
  justify-content: center;
  animation: rise var(--duration-slow) var(--ease-emphasized) 120ms both;
}
/* FIX-M0001-01 / FIX-M0001-06: Features sits on its own soft purple band. */
.features-band {
  background: linear-gradient(180deg, var(--color-brand-50), color-mix(in srgb, var(--color-brand-100) 70%, var(--color-bg)));
  border-top: 1px solid var(--color-brand-100);
  border-bottom: 1px solid var(--color-brand-100);
}
.section {
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-16) var(--space-6);
}
.section-title {
  font-size: var(--font-size-3xl);
  letter-spacing: -0.03em;
  text-align: center;
}
.section-sub {
  margin-top: var(--space-3);
  color: var(--color-text-muted);
  text-align: center;
}
.steps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-3);
  margin: var(--space-10) 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.steps li {
  position: relative;
  display: grid;
  justify-items: center;
  gap: var(--space-1);
  text-align: center;
}
.steps li + li::before {
  content: '';
  position: absolute;
  top: 18px;
  right: 50%;
  width: 100%;
  height: 2px;
  background: var(--color-brand-200);
  z-index: 0;
}
.step-no {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-text-inverse);
  font-weight: var(--font-weight-bold);
}
.step-name {
  margin-top: var(--space-1);
  font-weight: var(--font-weight-semibold);
}
.step-text {
  max-width: 14rem;
  font-size: var(--font-size-sm);
  color: var(--color-gray-600);
}
/* FIX-M0001-05: wider cards (3 + 2) so the text reads in comfortable lines. */
.features {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--space-4);
}
.feature {
  grid-column: span 2;
}
.feature:nth-child(4),
.feature:nth-child(5) {
  grid-column: span 3;
}
.feature {
  display: grid;
  align-content: start;
  gap: var(--space-3);
  padding: var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-xs);
  transition:
    transform var(--duration-normal) var(--ease-standard),
    box-shadow var(--duration-normal) var(--ease-standard);
}
.feature:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-md);
}
.feature-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  background: var(--color-primary-soft);
  color: var(--color-primary);
}
.feature-icon svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.feature-title {
  font-size: var(--font-size-lg);
  letter-spacing: -0.01em;
}
.feature-text {
  font-size: var(--font-size-md);
  line-height: 1.6;
  color: var(--color-gray-600);
}
/* © Laplap sits at the left, lined up with the logo; a short bar. */
.footer {
  display: flex;
  justify-content: flex-start;
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-3) var(--space-6);
  border-top: 1px solid var(--color-border);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
@media (max-width: 900px) {
  .hero {
    grid-template-columns: 1fr;
    padding-top: var(--space-10);
  }
  .steps {
    grid-template-columns: repeat(2, 1fr);
    row-gap: var(--space-6);
  }
  .steps li::before {
    display: none;
  }
  .feature,
  .feature:nth-child(4),
  .feature:nth-child(5) {
    grid-column: span 3;
  }
}
@media (max-width: 560px) {
  .feature,
  .feature:nth-child(4),
  .feature:nth-child(5) {
    grid-column: 1 / -1;
  }
}
@media (max-width: 560px) {
  .nav-inner {
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
  }
  .nav-links {
    gap: var(--space-3);
    font-size: var(--font-size-sm);
  }
  .nav-actions .btn-ghost {
    display: none;
  }
}
</style>
