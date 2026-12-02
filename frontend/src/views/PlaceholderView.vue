<script setup lang="ts">
defineProps<{ title: string; milestone: string }>()
</script>

<template>
  <main class="placeholder">
    <RouterLink to="/" class="logo">Laplap</RouterLink>
    <h1>{{ title }}</h1>
    <p>This screen arrives in milestone {{ milestone }}.</p>
  </main>
</template>

<style scoped>
.placeholder {
  display: grid;
  place-content: center;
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
</style>
