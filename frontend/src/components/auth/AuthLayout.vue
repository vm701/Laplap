<script setup lang="ts">
/** Shared frame of the account pages (M0002–M0004): brand panel + form card. */
import AppLogo from '@/components/brand/AppLogo.vue'

defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <div class="auth">
    <aside class="brand" aria-hidden="true">
      <RouterLink to="/" class="logo" tabindex="-1"><AppLogo :size="26" /></RouterLink>
      <!-- FIX-M0003-08: the slogan sits right under the logo on every account page, so it is never cut off. -->
      <div class="brand-copy">
        <p class="brand-title">Know your time.</p>
        <p class="brand-sub">Plan every item, run the clock, and see what you really finished.</p>
      </div>
      <!-- FIX-M0002-02: the orbits now read as a clock — tick marks, a sweeping hand and a trail of time passed. -->
      <div class="rings">
        <span class="ticks" />
        <span class="sweep" />
        <span class="ring ring-1" />
        <span class="ring ring-2" />
        <span class="ring ring-3" />
        <span class="hub" />
      </div>
    </aside>

    <main class="panel">
      <RouterLink to="/" class="logo logo-mobile"><AppLogo :size="26" /></RouterLink>
      <div class="card">
        <header class="card-head">
          <h1 class="title">{{ title }}</h1>
          <p v-if="subtitle" class="subtitle">{{ subtitle }}</p>
        </header>
        <slot />
      </div>
      <footer class="foot">
        <slot name="footer" />
      </footer>
    </main>
  </div>
</template>

<style scoped>
.auth {
  display: grid;
  grid-template-columns: minmax(320px, 5fr) 7fr;
  min-height: 100vh;
}
.brand {
  --logo-accent: var(--color-gray-0);
  position: sticky;
  top: 0;
  align-self: start;
  height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: var(--space-12);
  padding: var(--space-10);
  overflow: hidden;
  color: var(--color-text-inverse);
  background:
    radial-gradient(40rem 28rem at 110% 110%, var(--color-brand-300), transparent 60%),
    linear-gradient(160deg, var(--color-brand-700), var(--color-brand-500));
}
.logo {
  display: inline-flex;
  align-self: flex-start;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  color: inherit;
  letter-spacing: -0.02em;
}
.brand-copy {
  position: relative;
  z-index: 1;
  display: grid;
  gap: var(--space-3);
  max-width: 22rem;
  animation: rise var(--duration-slow) var(--ease-emphasized) both;
}
.brand-title {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-tight);
  letter-spacing: -0.03em;
}
.brand-sub {
  opacity: 0.85;
}
.rings {
  position: absolute;
  right: -6rem;
  bottom: -4rem;
  width: 26rem;
  height: 26rem;
}
/* 60 ticks, every fifth one longer, like a watch face. */
.ticks {
  position: absolute;
  inset: -1.25rem;
  border-radius: 50%;
  background: repeating-conic-gradient(rgb(255 255 255 / 0.45) 0 0.6deg, transparent 0.6deg 6deg);
  mask: radial-gradient(circle, transparent 66%, #000 67%, #000 70%, transparent 71%);
}
.ticks::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: repeating-conic-gradient(rgb(255 255 255 / 0.7) 0 1.2deg, transparent 1.2deg 30deg);
  mask: radial-gradient(circle, transparent 63%, #000 64%, #000 70%, transparent 71%);
}
/* The time that has passed: a soft trail behind a hand that sweeps once a minute. */
.sweep {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: conic-gradient(from 0deg, transparent 0deg, rgb(255 255 255 / 0.16) 300deg, rgb(255 255 255 / 0.5) 359deg, transparent 360deg);
  animation: spin 60s linear infinite;
}
.hub {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 14px;
  height: 14px;
  margin: -7px 0 0 -7px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.85);
}
.ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid rgb(255 255 255 / 0.18);
  animation: spin 24s linear infinite;
}
.ring::after {
  content: '';
  position: absolute;
  top: -6px;
  left: 50%;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.85);
}
.ring-2 {
  inset: 3.5rem;
  animation-duration: 16s;
  animation-direction: reverse;
}
.ring-3 {
  inset: 7rem;
  animation-duration: 10s;
}
.panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-6);
  padding: var(--space-10) var(--space-6);
}
.logo-mobile {
  display: none;
  color: var(--color-text);
}
.card {
  width: 100%;
  max-width: 440px;
  display: grid;
  gap: var(--space-6);
  animation: rise var(--duration-slow) var(--ease-emphasized) both;
}
.card-head {
  display: grid;
  gap: var(--space-2);
}
.title {
  font-size: var(--font-size-2xl);
  letter-spacing: -0.02em;
}
.subtitle {
  color: var(--color-text-muted);
}
.foot {
  width: 100%;
  max-width: 440px;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 860px) {
  .auth {
    grid-template-columns: 1fr;
  }
  .brand {
    display: none;
  }
  .logo-mobile {
    display: block;
  }
  .panel {
    justify-content: flex-start;
    padding-top: var(--space-8);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ring,
  .sweep {
    animation: none;
  }
}
</style>
