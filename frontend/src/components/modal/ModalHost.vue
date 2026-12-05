<script setup lang="ts">
/**
 * Renders every modal opened with useModalStore().open(). Mount once in App.vue.
 * FIX2-17: only the top modal and the one right under it are drawn (closing the top shows the one under it);
 * deeper ones stay mounted but are not rendered, and only the bottom modal blurs the page behind it.
 */
import { computed } from 'vue'
import BaseModal from './BaseModal.vue'
import ModalContent from './ModalContent'
import { useModalStore } from '@/stores/modals'

const modals = useModalStore()

/** Open modals from the top: 0 = top, 1 = right under it, … (closing ones are not counted). */
const depth = computed(() => {
  const open = modals.entries.filter((e) => e.open)
  return new Map(open.map((e, i) => [e.id, open.length - 1 - i]))
})
const bottomId = computed(() => modals.entries.find((e) => e.open)?.id ?? null)
</script>

<template>
  <BaseModal
    v-for="entry in modals.entries"
    :key="entry.id"
    :open="entry.open"
    :title="entry.options.title"
    :size="entry.options.size"
    :close-on-backdrop="entry.options.closeOnBackdrop ?? true"
    :buried="(depth.get(entry.id) ?? 0) >= 2"
    :blur="entry.id === bottomId"
    @close="modals.close(entry.id)"
    @after-leave="modals.remove(entry.id)"
  >
    <ModalContent :entry-id="entry.id">
      <component
        :is="entry.component"
        v-bind="entry.props"
        @close="(result: unknown) => modals.close(entry.id, result)"
      />
    </ModalContent>
  </BaseModal>
</template>
