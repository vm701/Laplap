<template>
  <main class="not-found">
    <p class="code">404</p>
    <h1>Page not found</h1>
    <RouterLink to="/" class="btn btn-primary">Go home</RouterLink>
  </main>
</template>

<style scoped>
.not-found {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--space-4);
  min-height: 100vh;
}
.code {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-primary);
}
</style>
