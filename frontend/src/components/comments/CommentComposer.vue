<script setup lang="ts">
/**
 * The comment box: on top of the list for a new comment, and — FIX-C0002-04 (A) — right under the comment
 * being answered for a reply, so that comment stays in view. No placeholder (FIX-C0002-03); the resize grip
 * comes from GripTextarea (FIX-C0002-02). Ctrl/⌘+Enter posts; Escape cancels a reply.
 */
import { computed, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import GripTextarea from '@/components/comments/GripTextarea.vue'
import type { Comment } from '@/api/community'
import { charCount } from '@/lib/itemTree'

const MAX = 1000

const props = defineProps<{ posting: boolean; replyTo?: Comment | null }>()
const emit = defineEmits<{ submit: []; cancel: [] }>()
const draft = defineModel<string>({ required: true })

const field = ref<InstanceType<typeof GripTextarea> | null>(null)
const length = computed(() => charCount(draft.value.trim()))
const canPost = computed(() => !props.posting && length.value > 0 && length.value <= MAX)

function submit() {
  if (canPost.value) emit('submit')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    submit()
  } else if (event.key === 'Escape' && props.replyTo) {
    event.stopPropagation()
    emit('cancel')
  }
}

defineExpose({
  focus: () => field.value?.focus(),
  scrollIntoView: (opts?: ScrollIntoViewOptions) => field.value?.scrollIntoView(opts),
})
</script>

<template>
  <form class="composer" :class="{ inline: replyTo }" @submit.prevent="submit">
    <div v-if="replyTo" class="replying">
      <AppIcon name="reply" :size="14" />
      <span>
        Replying to <strong>@{{ replyTo.author.username }}</strong>
      </span>
    </div>
    <GripTextarea
      ref="field"
      v-model="draft"
      rows="2"
      :maxlength="MAX"
      :aria-label="replyTo ? `Reply to @${replyTo.author.username}` : 'Comment'"
      :disabled="posting"
      @keydown="onKeydown"
    />
    <div class="composer-actions">
      <span v-if="draft" class="count" :class="{ over: length > MAX }"
        >{{ length }} / {{ MAX }}</span
      >
      <button
        v-if="replyTo"
        type="button"
        class="btn btn-ghost btn-sm"
        :disabled="posting"
        @click="emit('cancel')"
      >
        Cancel
      </button>
      <button
        type="submit"
        class="btn btn-primary"
        :class="{ 'btn-sm': replyTo }"
        :disabled="!canPost"
      >
        {{ posting ? 'Posting…' : replyTo ? 'Reply' : 'Post' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.composer {
  display: grid;
  gap: var(--space-2);
}
.composer.inline {
  margin-top: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-left: 3px solid var(--color-primary);
  border-radius: var(--radius-md);
  background: var(--color-surface-sunken);
}
.composer-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
}
.count {
  margin-right: auto;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.count.over {
  color: var(--color-danger);
}
.replying {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-primary);
}
.btn-sm {
  height: 30px;
  padding: 0 var(--space-3);
  font-size: var(--font-size-sm);
}
</style>
