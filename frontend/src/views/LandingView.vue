<script setup lang="ts">
import { useRoute } from 'vue-router'
import LapDemo from '@/components/landing/LapDemo.vue'
import { useAuthStore } from '@/stores/auth'
import { HOME_AFTER_SIGN_IN } from '@/utils/redirect'

/** M0001 Landing: hero, features, about. */
const auth = useAuthStore()
const route = useRoute()

/** M0001-01: logo and Home always bring you back to the top of the landing page. */
function goTop(event: MouseEvent) {
  if (route.path === '/' && !route.hash) {
    event.preventDefault()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const features = [
  {
    icon: 'timer',
    title: 'A time limit for every item',
    text: 'Break your work into items and sub-items, and give each one the time it deserves.',
  },
  {
    icon: 'play',
    title: 'Play it like a stopwatch',
    text: 'Run through your lap item by item with a countdown, and mark each one ✓ or ✕.',
  },
  {
    icon: 'history',
    title: 'History that remembers',
    text: 'Every run is saved with real times per item, so you can compare plans with reality.',
  },
  {
    icon: 'share',
    title: 'Share with the community',
    text: 'Publish your best laps. Like, comment on and download laps others have made.',
  },
  {
    icon: 'grid',
    title: 'One format, many uses',
    text: 'Interview answers, presentations, daily tasks or quizzes — it is all items and time.',
  },
] as const

const steps = [
  { name: 'Plan', text: 'Write your lap' },
  { name: 'Play', text: 'Run the clock' },
  { name: 'Review', text: 'Check your history' },
  { name: 'Share', text: 'Publish to the community' },
]
</script>

<template>
  <div class="landing">
    <header class="nav">
      <div class="nav-inner">
        <RouterLink to="/" class="logo" @click="goTop">Laplap</RouterLink>
        <nav class="nav-links" aria-label="Main">
          <RouterLink to="/" @click="goTop">Home</RouterLink>
          <RouterLink :to="{ path: '/', hash: '#features' }">Features</RouterLink>
          <RouterLink :to="{ path: '/', hash: '#about' }">About</RouterLink>
        </nav>
        <div class="nav-actions">
          <RouterLink v-if="auth.signedIn" :to="HOME_AFTER_SIGN_IN" class="btn btn-primary small">
            Open app
          </RouterLink>
          <template v-else>
            <RouterLink to="/signin" class="btn btn-ghost small">Sign in</RouterLink>
            <RouterLink to="/signup" class="btn btn-primary small">Sign up</RouterLink>
          </template>
        </div>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">Time-boxed practice, made visible</p>
          <h1 class="hero-title">Know your <span class="accent">time.</span></h1>
          <p class="hero-sub">
            Give every item a time limit. Run through them. See what you actually finished — and how
            long it really took.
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

      <section id="features" class="section">
        <h2 class="section-title">Everything a lap needs</h2>
        <p class="section-sub">Plan it, play it, look back on it, and share it.</p>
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

      <section id="about" class="section about">
        <h2 class="section-title">About</h2>
        <p class="about-text">
          Laplap is a personal web project. It started from a simple question: when you practice
          answers for a presentation or an interview, did you really finish within the time limit?
          Laplap records it instead of guessing. It is free to use and keeps no personal information
          — not even an email address.
        </p>
      </section>
    </main>

    <footer class="footer">
      <span>© Laplap</span>
      <span>A personal web project</span>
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
.nav {
  position: sticky;
  top: 0;
  z-index: var(--z-sidebar);
  backdrop-filter: blur(12px);
  background: color-mix(in srgb, var(--color-bg) 72%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--color-border) 60%, transparent);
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
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  align-items: center;
  gap: var(--space-12);
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-16) var(--space-6);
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
.hero-sub {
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
  display: grid;
  justify-items: center;
  gap: var(--space-1);
  text-align: center;
}
.step-no {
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
  font-weight: var(--font-weight-semibold);
}
.step-text {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-4);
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
  font-size: var(--font-size-md);
}
.feature-text {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.about-text {
  max-width: 44rem;
  margin: var(--space-6) auto 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-muted);
  text-align: center;
}
.footer {
  display: flex;
  justify-content: space-between;
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-6);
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
