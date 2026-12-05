<script setup lang="ts">
/**
 * C0001 lap detail (my private lap), split from C0002 by FIX-C0001-01.
 * Badge, `by` me, "Based on …" for downloaded copies (C0002-07) and the items (C0001-02). Edit (C0001-03)
 * sits on the same line as the badge and byline, at the right — not below them as a separate toolbar.
 */
import AppIcon from '@/components/ui/AppIcon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import ReadOnlyItemList from '@/components/lap/ReadOnlyItemList.vue'
import type { LapDetail } from '@/api/community'

defineProps<{ lap: LapDetail }>()
const emit = defineEmits<{
  'go-to-lap': [id: number]
  'open-source': []
  profile: [username: string]
}>()
</script>

<template>
  <div class="private-detail">
    <header class="head">
      <div class="head-row">
        <div class="byline">
          <span class="badge private">
            <AppIcon name="lock" :size="12" />
            Private
          </span>
          <span class="by">by</span>
          <span class="author">
            <UserAvatar
              :username="lap.author.username"
              :image-url="lap.author.profileImageUrl"
              :size="24"
            />
            {{ lap.author.username }}
          </span>
        </div>
        <button
          v-if="lap.mine"
          type="button"
          class="btn btn-primary edit"
          @click="emit('go-to-lap', lap.id)"
        >
          <AppIcon name="edit" :size="16" /> Edit
        </button>
      </div>

      <p v-if="lap.source" class="source">
        <AppIcon name="copy" :size="14" />
        <template v-if="lap.source.available">
          Based on
          <button type="button" class="link strong" @click="emit('open-source')">
            "{{ lap.source.title }}"
          </button>
          by
          <button type="button" class="link" @click="emit('profile', lap.source.username ?? '')">
            @{{ lap.source.username }}
          </button>
        </template>
        <template v-else>Based on a lap that's no longer available</template>
      </p>
    </header>

    <section class="items" aria-label="Items">
      <ReadOnlyItemList :items="lap.items" />
    </section>
  </div>
</template>

<style scoped src="./lapDetailStyles.css"></style>
<style scoped>
.private-detail {
  display: grid;
  /* FIX2-18: rows sit at the top even when the modal is taller than them (no items): the title, the byline with
     Edit and the "no items" line stay together instead of spreading over the modal's minimum height. */
  align-content: start;
  gap: var(--space-4);
}
.head {
  display: grid;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}
.head-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.edit {
  flex-shrink: 0;
}
</style>
