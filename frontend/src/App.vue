<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { RouterView } from 'vue-router'
import DialogHost from '@/components/dialog/DialogHost.vue'
import ModalHost from '@/components/modal/ModalHost.vue'
import { installOverlayKeyboard } from '@/stores/overlay'

const uninstall = installOverlayKeyboard()
onBeforeUnmount(uninstall)
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition name="page" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>
  <ModalHost />
  <DialogHost />
</template>

<style>
.page-enter-active,
.page-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}
.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.page-leave-to {
  opacity: 0;
}
</style>
