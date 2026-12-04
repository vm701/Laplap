<script setup lang="ts">
/**
 * One comment or reply (C0002-06): avatar, username (opens the profile unless it is me), time, an @mention
 * in front of replies to replies, "edited" with the edit time shown inline, and Reply / Edit / Delete.
 */
import { nextTick, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import GripTextarea from '@/components/comments/GripTextarea.vue'
import type { Comment } from '@/api/community'
import { charCount } from '@/lib/itemTree'
import { formatDateTime } from '@/utils/time'

const MAX = 1000

const props = defineProps<{ comment: Comment; editing: boolean; busy: boolean }>()
const emit = defineEmits<{
  reply: []
  startEdit: []
  cancelEdit: []
  save: [content: string]
  delete: []
  profile: [username: string]
}>()

const draft = ref('')
const editor = ref<InstanceType<typeof GripTextarea> | null>(null)

watch(
  () => props.editing,
  async (on) => {
    if (!on) return
    draft.value = props.comment.content
    await nextTick()
    editor.value?.focus()
  },
  { immediate: true },
)

function save() {
  const text = draft.value.trim()
  if (!text || charCount(text) > MAX) return
  if (text === props.comment.content) {
    emit('cancelEdit')
    return
  }
  emit('save', text)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    emit('cancelEdit')
  } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    save()
  }
}
</script>

<template>
  <article class="comment" :class="{ reply: comment.parentId !== null }">
    <component
      :is="comment.mine ? 'span' : 'button'"
      :type="comment.mine ? undefined : 'button'"
      class="avatar-link"
      :aria-label="comment.mine ? undefined : `Open @${comment.author.username}'s profile`"
      @click="!comment.mine && emit('profile', comment.author.username)"
    >
      <UserAvatar
        :username="comment.author.username"
        :image-url="comment.author.profileImageUrl"
        :size="comment.parentId === null ? 32 : 26"
      />
    </component>
    <div class="body">
      <header class="meta">
        <button
          v-if="!comment.mine"
          type="button"
          class="name link"
          @click="emit('profile', comment.author.username)"
        >
          {{ comment.author.username }}
        </button>
        <span v-else class="name">{{ comment.author.username }} <span class="you">(you)</span></span>
        <time :datetime="comment.createdAt">{{ formatDateTime(comment.createdAt) }}</time>
        <span v-if="comment.editedAt" class="edited">
          · edited <time :datetime="comment.editedAt">{{ formatDateTime(comment.editedAt) }}</time>
        </span>
      </header>

      <form v-if="editing" class="edit" @submit.prevent="save">
        <!-- FIX-C0002-02: same resize grip as the comment box. -->
        <GripTextarea
          ref="editor"
          v-model="draft"
          :min-height="72"
          rows="3"
          :maxlength="MAX"
          aria-label="Edit comment"
          :disabled="busy"
          @keydown="onKeydown"
        />
        <div class="edit-actions">
          <span class="count" :class="{ over: charCount(draft) > MAX }">{{ charCount(draft) }} / {{ MAX }}</span>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="emit('cancelEdit')">
            Cancel
          </button>
          <button
            type="submit"
            class="btn btn-primary btn-sm"
            :disabled="busy || !draft.trim() || charCount(draft.trim()) > MAX"
          >
            Save
          </button>
        </div>
      </form>
      <p v-else class="text">
        <button
          v-if="comment.mentionedUsername"
          type="button"
          class="mention link"
          @click="emit('profile', comment.mentionedUsername)"
        >
          @{{ comment.mentionedUsername }}</button
        >{{ comment.mentionedUsername ? ' ' : '' }}{{ comment.content }}
      </p>

      <div v-if="!editing" class="actions">
        <button type="button" class="action" @click="emit('reply')">
          <AppIcon name="reply" :size="14" /> Reply
        </button>
        <template v-if="comment.mine">
          <button type="button" class="action" :disabled="busy" @click="emit('startEdit')">
            <AppIcon name="edit" :size="14" /> Edit
          </button>
          <button type="button" class="action danger" :disabled="busy" @click="emit('delete')">
            <AppIcon name="trash" :size="14" /> Delete
          </button>
        </template>
      </div>
    </div>
  </article>
</template>

<style scoped>
.comment {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--space-3);
}
.avatar-link {
  align-self: start;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: none;
}
button.avatar-link {
  cursor: pointer;
}
.body {
  min-width: 0;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
}
.name {
  font-weight: var(--font-weight-semibold);
  color: var(--color-text);
}
.you {
  font-weight: var(--font-weight-regular, 400);
  color: var(--color-text-muted);
}
.link {
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  cursor: pointer;
}
.name.link:hover,
.mention:hover {
  text-decoration: underline;
}
time,
.edited {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.text {
  margin-top: 2px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.mention {
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
}
.actions {
  display: flex;
  gap: var(--space-1);
  margin-top: var(--space-1);
  margin-left: calc(-1 * var(--space-2));
}
.action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-standard),
    color var(--duration-fast) var(--ease-standard);
}
.action:hover:not(:disabled) {
  background: var(--color-surface-sunken);
  color: var(--color-text);
}
.action.danger:hover:not(:disabled) {
  color: var(--color-danger);
}
.edit {
  display: grid;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.edit-actions {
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
.btn-sm {
  height: 30px;
  padding: 0 var(--space-3);
  font-size: var(--font-size-sm);
}
</style>
