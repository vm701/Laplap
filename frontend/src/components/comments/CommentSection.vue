<script setup lang="ts">
/**
 * Comments of a published lap (C0002-06, D-12): a composer on top, roots newest first loaded 10 at a time
 * as the list scrolls, replies oldest first under each root with "View N more replies". A reply to a reply
 * goes under the same root and the server adds the @mention. My new comment appears at once without
 * reloading; only my own comments can be edited or deleted.
 */
import { computed, nextTick, onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import CommentItem from '@/components/comments/CommentItem.vue'
import { commentsApi, type Comment } from '@/api/community'
import { useDialog } from '@/composables/useDialog'
import { useInfiniteList } from '@/composables/useInfiniteList'
import {
  addLoadedReplies,
  appendReply,
  hiddenReplies,
  prependRoot,
  removeComment,
  replaceComment,
} from '@/lib/community'
import { charCount } from '@/lib/itemTree'
import { ApiError } from '@/utils/api'

const MAX = 1000
const COMMENT_GONE = 'This comment has been deleted.'

const props = defineProps<{ lapId: number }>()
const emit = defineEmits<{
  /** The lap's comment count moved by this much. */
  countChange: [delta: number]
  /** DEL-03: the lap is gone or no longer published. */
  lapMissing: []
  profile: [username: string]
}>()

const dialog = useDialog()

const list = useInfiniteList<Comment>(async (cursor, signal) => {
  try {
    return await commentsApi.list(props.lapId, cursor, signal)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) emit('lapMissing')
    throw e
  }
})

const draft = ref('')
const posting = ref(false)
const replyTo = ref<Comment | null>(null)
const editingId = ref<number | null>(null)
const busyId = ref<number | null>(null)
const loadingReplies = ref<number | null>(null)
const composer = ref<HTMLTextAreaElement | null>(null)

const length = computed(() => charCount(draft.value.trim()))
const canPost = computed(() => !posting.value && length.value > 0 && length.value <= MAX)

function setRoots(roots: Comment[]) {
  list.items.value = roots
  triggerRef(list.items)
}

/** True when the server says this comment is gone (or not mine) while its lap is still there (DEL-03). */
function isCommentGone(e: unknown): boolean {
  return e instanceof ApiError && e.code === 'COMMENT_NOT_FOUND'
}

/** Takes a comment that turned out to be gone off the list, with its replies. */
function dropComment(comment: Comment) {
  const { roots, removed } = removeComment(list.items.value, comment.id)
  setRoots(roots)
  if (replyTo.value && (replyTo.value.id === comment.id || replyTo.value.parentId === comment.id)) replyTo.value = null
  if (editingId.value === comment.id) editingId.value = null
  if (removed) emit('countChange', -removed)
}

/**
 * DEL-03: `COMMENT_NOT_FOUND` means only this comment is gone (the lap is fine), so it leaves the list and the
 * user is told; any other 404 means the lap itself is gone or hidden, which the modal handles.
 */
function failed(e: unknown, fallback: string, target: Comment | null = null, goneMessage = COMMENT_GONE): boolean {
  if (isCommentGone(e)) {
    if (target) dropComment(target)
    dialog.toast(goneMessage, { variant: 'info' })
    return true
  }
  if (e instanceof ApiError && e.status === 404) {
    emit('lapMissing')
    return true
  }
  dialog.toast(e instanceof Error ? e.message : fallback, { variant: 'error' })
  return false
}

async function startReply(comment: Comment) {
  replyTo.value = comment
  editingId.value = null
  await nextTick()
  composer.value?.focus()
  composer.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

async function post() {
  if (!canPost.value) return
  posting.value = true
  try {
    const target = replyTo.value
    const created = await commentsApi.create(props.lapId, draft.value.trim(), target?.id ?? null)
    setRoots(created.parentId === null ? prependRoot(list.items.value, created) : appendReply(list.items.value, created))
    emit('countChange', 1)
    draft.value = ''
    replyTo.value = null
  } catch (e) {
    // The draft stays, so a reply to a deleted comment can still be posted as a comment.
    const target = replyTo.value
    failed(e, 'Could not post your comment.', target, "The comment you're replying to has been deleted.")
  } finally {
    posting.value = false
  }
}

function onComposerKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    void post()
  } else if (event.key === 'Escape' && replyTo.value) {
    event.stopPropagation()
    replyTo.value = null
  }
}

async function save(comment: Comment, content: string) {
  busyId.value = comment.id
  try {
    const edited = await commentsApi.update(comment.id, content)
    setRoots(replaceComment(list.items.value, edited))
    editingId.value = null
  } catch (e) {
    failed(e, 'Could not save your comment.', comment)
  } finally {
    busyId.value = null
  }
}

async function remove(comment: Comment) {
  const replies = comment.parentId === null ? (comment.replyCount ?? 0) : 0
  const ok = await dialog.confirm(
    replies > 0
      ? `This comment and its ${replies} ${replies === 1 ? 'reply' : 'replies'} will be deleted.`
      : 'This comment will be deleted.',
    { title: 'Delete this comment?', confirmText: 'Delete', danger: true },
  )
  if (!ok) return
  busyId.value = comment.id
  try {
    await commentsApi.remove(comment.id)
  } catch (e) {
    // A comment that is already gone counts as deleted; a gone lap (or any other error) is reported.
    if (!isCommentGone(e)) {
      failed(e, 'Could not delete your comment.')
      busyId.value = null
      return
    }
  }
  busyId.value = null
  dropComment(comment)
  dialog.toast('Comment deleted.', { variant: 'success' })
}

async function moreReplies(root: Comment) {
  if (!root.repliesCursor) return
  loadingReplies.value = root.id
  try {
    const page = await commentsApi.replies(root.id, root.repliesCursor)
    setRoots(addLoadedReplies(list.items.value, root.id, page.items, page.nextCursor))
  } catch (e) {
    failed(e, 'Could not load the replies.', root)
  } finally {
    loadingReplies.value = null
  }
}

onMounted(() => void list.reset())
</script>

<template>
  <section class="comments" aria-label="Comments">
    <form class="composer" @submit.prevent="post">
      <Transition name="chip">
        <div v-if="replyTo" class="replying">
          <AppIcon name="reply" :size="14" />
          <span>
            Replying to <strong>@{{ replyTo.author.username }}</strong>
          </span>
          <button type="button" class="chip-close" aria-label="Cancel reply" @click="replyTo = null">
            <AppIcon name="close" :size="14" />
          </button>
        </div>
      </Transition>
      <textarea
        ref="composer"
        v-model="draft"
        class="input"
        rows="2"
        :maxlength="MAX"
        :placeholder="replyTo ? `Reply to @${replyTo.author.username}` : 'Add a comment'"
        aria-label="Comment"
        :disabled="posting"
        @keydown="onComposerKeydown"
      />
      <div class="composer-actions">
        <span v-if="draft" class="count" :class="{ over: length > MAX }">{{ length }} / {{ MAX }}</span>
        <button type="submit" class="btn btn-primary" :disabled="!canPost">
          {{ posting ? 'Posting…' : 'Post' }}
        </button>
      </div>
    </form>

    <div class="list" aria-live="polite">
      <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="3" :height="56" />

      <p v-else-if="list.loadedOnce.value && list.items.value.length === 0 && !list.error.value" class="empty">
        <AppIcon name="comment" :size="24" />
        No comments yet. Be the first to say something.
      </p>

      <TransitionGroup tag="ul" name="comment" class="roots">
        <li v-for="root in list.items.value" :key="root.id" class="thread">
          <CommentItem
            :comment="root"
            :editing="editingId === root.id"
            :busy="busyId === root.id"
            @reply="startReply(root)"
            @start-edit="editingId = root.id"
            @cancel-edit="editingId = null"
            @save="(content) => save(root, content)"
            @delete="remove(root)"
            @profile="(name) => emit('profile', name)"
          />
          <TransitionGroup v-if="root.replies?.length" tag="ul" name="comment" class="replies">
            <li v-for="reply in root.replies" :key="reply.id">
              <CommentItem
                :comment="reply"
                :editing="editingId === reply.id"
                :busy="busyId === reply.id"
                @reply="startReply(reply)"
                @start-edit="editingId = reply.id"
                @cancel-edit="editingId = null"
                @save="(content) => save(reply, content)"
                @delete="remove(reply)"
                @profile="(name) => emit('profile', name)"
              />
            </li>
          </TransitionGroup>
          <button
            v-if="hiddenReplies(root) > 0 && root.repliesCursor"
            type="button"
            class="more-replies"
            :disabled="loadingReplies === root.id"
            @click="moreReplies(root)"
          >
            <AppIcon name="chevron" :size="14" />
            {{
              loadingReplies === root.id
                ? 'Loading…'
                : `View ${hiddenReplies(root)} more ${hiddenReplies(root) === 1 ? 'reply' : 'replies'}`
            }}
          </button>
        </li>
      </TransitionGroup>

      <div v-if="list.error.value" class="error">
        <p>{{ list.error.value }}</p>
        <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
      </div>
      <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value" />
      <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
    </div>
  </section>
</template>

<style scoped>
.comments {
  display: grid;
  gap: var(--space-4);
  align-content: start;
}
.composer {
  display: grid;
  gap: var(--space-2);
}
.composer textarea {
  min-height: 64px;
  resize: vertical;
}
.composer-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3);
}
.count {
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
  justify-self: start;
  gap: var(--space-2);
  padding: 4px 6px 4px 10px;
  border-radius: var(--radius-full);
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: var(--font-size-sm);
}
.chip-close {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.chip-close:hover {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
}
.chip-enter-active,
.chip-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}
.chip-enter-from,
.chip-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
.list {
  display: grid;
  gap: var(--space-3);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.roots {
  display: grid;
  gap: var(--space-5);
}
.thread {
  display: grid;
  gap: var(--space-3);
}
.replies {
  display: grid;
  gap: var(--space-3);
  margin-left: 44px;
  padding-left: var(--space-3);
  border-left: 2px solid var(--color-border);
}
.more-replies {
  display: inline-flex;
  align-items: center;
  justify-self: start;
  gap: 4px;
  margin-left: 44px;
  padding: 4px var(--space-2);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}
.more-replies:hover:not(:disabled) {
  background: var(--color-primary-soft);
}
.comment-enter-active,
.comment-leave-active {
  transition:
    opacity var(--duration-normal, 200ms) var(--ease-standard),
    transform var(--duration-normal, 200ms) var(--ease-standard);
}
.comment-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}
.comment-leave-to {
  opacity: 0;
  transform: translateX(8px);
}
.empty,
.error {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  padding: var(--space-8) var(--space-4);
  text-align: center;
  color: var(--color-text-muted);
}
.error p {
  color: var(--color-danger);
}
.more {
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.sentinel {
  height: 1px;
}
@media (max-width: 640px) {
  .replies,
  .more-replies {
    margin-left: var(--space-4);
  }
}
</style>
