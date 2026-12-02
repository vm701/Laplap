<script setup lang="ts">
/** Renders every modal opened with useModalStore().open(). Mount once in App.vue. */
import BaseModal from './BaseModal.vue'
import ModalContent from './ModalContent'
import { useModalStore } from '@/stores/modals'

const modals = useModalStore()
</script>

<template>
  <BaseModal
    v-for="entry in modals.entries"
    :key="entry.id"
    :open="entry.open"
    :title="entry.options.title"
    :size="entry.options.size"
    :close-on-backdrop="entry.options.closeOnBackdrop ?? true"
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
