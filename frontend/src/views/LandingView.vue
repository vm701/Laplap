<script setup lang="ts">
/** M0001 skeleton. The full landing page (features, about, hero demo) is built in M2. */
</script>

<template>
  <div class="landing">
    <header class="nav">
      <RouterLink to="/" class="logo">Laplap</RouterLink>
      <nav class="nav-links">
        <RouterLink to="/">Home</RouterLink>
      </nav>
    </header>
    <main class="hero">
      <h1 class="hero-title">Know your time.</h1>
      <p class="hero-sub">
        Give every item a time limit. Run through them. See what you actually finished.
      </p>
      <div class="hero-actions">
        <RouterLink to="/signup" class="btn btn-primary">Get started</RouterLink>
        <RouterLink to="/signin" class="btn btn-secondary">Sign in</RouterLink>
      </div>
    </main>
  </div>
</template>

<style scoped>
.landing {
  min-height: 100vh;
  background:
    radial-gradient(60rem 30rem at 80% -10%, var(--color-brand-100), transparent 70%),
    var(--color-bg);
}
.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1120px;
  margin: 0 auto;
  padding: var(--space-6);
}
.logo {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text);
}
.nav-links a {
  color: var(--color-text-muted);
  font-weight: var(--font-weight-medium);
}
.hero {
  display: grid;
  justify-items: center;
  gap: var(--space-6);
  max-width: 760px;
  margin: 0 auto;
  padding: var(--space-16) var(--space-6);
  text-align: center;
  animation: rise var(--duration-slow) var(--ease-emphasized) both;
}
.hero-title {
  font-size: var(--font-size-display);
  line-height: var(--line-height-tight);
  letter-spacing: -0.03em;
}
.hero-sub {
  font-size: var(--font-size-lg);
  color: var(--color-text-muted);
}
.hero-actions {
  display: flex;
  gap: var(--space-3);
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
</style>
