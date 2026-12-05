<script setup lang="ts">
/**
 * Comments of a published lap (C0002-06, D-12): a composer on top for new comments — a reply is written in a
 * box right under the comment it answers (FIX-C0002-04, option A) — roots newest first loaded 10 at a time
 * as the list scrolls, replies oldest first under each root with "View N more replies". A reply to a reply
 * goes under the same root and the server adds the @mention. My new comment appears at once without
 * reloading; only my own comments can be edited or deleted.
 */
import { nextTick, onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import CommentItem from '@/components/comments/CommentItem.vue'
import CommentComposer from '@/components/comments/CommentComposer.vue'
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
const replyDraft = ref('')
const posting = ref(false)
const replyTo = ref<Comment | null>(null)
const editingId = ref<number | null>(null)
const busyId = ref<number | null>(null)
const loadingReplies = ref<number | null>(null)
// The reply box lives inside the v-for, so it is kept through a function ref (only one is ever open).
let replyComposer: InstanceType<typeof CommentComposer> | null = null
function setReplyComposer(el: unknown) {
  replyComposer = (el as InstanceType<typeof CommentComposer> | null) ?? null
}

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
  if (replyTo.value && (replyTo.value.id === comment.id || replyTo.value.parentId === comment.id))
    replyTo.value = null
  if (editingId.value === comment.id) editingId.value = null
  if (removed) emit('countChange', -removed)
}

/**
 * DEL-03: `COMMENT_NOT_FOUND` means only this comment is gone (the lap is fine), so it leaves the list and the
 * user is told; any other 404 means the lap itself is gone or hidden, which the modal handles.
 */
function failed(
  e: unknown,
  fallback: string,
  target: Comment | null = null,
  goneMessage = COMMENT_GONE,
): boolean {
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

/** FIX-C0002-04: the reply box opens right under the comment being answered; the page does not jump. */
async function startReply(comment: Comment) {
  if (replyTo.value?.id !== comment.id) replyDraft.value = ''
  replyTo.value = comment
  editingId.value = null
  await nextTick()
  replyComposer?.focus()
  replyComposer?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

function cancelReply() {
  replyTo.value = null
  replyDraft.value = ''
}

async function post(target: Comment | null) {
  const text = (target ? replyDraft : draft).value.trim()
  if (!text || charCount(text) > MAX || posting.value) return
  posting.value = true
  try {
    const created = await commentsApi.create(props.lapId, text, target?.id ?? null)
    setRoots(
      created.parentId === null
        ? prependRoot(list.items.value, created)
        : appendReply(list.items.value, created),
    )
    emit('countChange', 1)
    if (target) cancelReply()
    else draft.value = ''
    // FIX2-21: replying under "View N more replies" fetches the hidden ones too, so the thread reads in order.
    if (created.parentId !== null) void loadHiddenReplies(created.parentId)
  } catch (e) {
    // A reply to a comment deleted meanwhile: the box closes with the comment; the text is moved to the
    // top box so it can still be posted as a comment.
    if (target && isCommentGone(e) && !draft.value.trim()) draft.value = replyDraft.value
    failed(
      e,
      'Could not post your comment.',
      target,
      "The comment you're replying to has been deleted.",
    )
  } finally {
    posting.value = false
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

/** FIX2-21: every reply of a root not shown yet, page by page (quietly: the posted reply is already there). */
async function loadHiddenReplies(rootId: number) {
  for (let guard = 0; guard < 50; guard++) {
    const root = list.items.value.find((r) => r.id === rootId)
    if (!root?.repliesCursor || hiddenReplies(root) === 0) return
    loadingReplies.value = rootId
    try {
      const page = await commentsApi.replies(rootId, root.repliesCursor)
      setRoots(addLoadedReplies(list.items.value, rootId, page.items, page.nextCursor))
    } catch {
      return // "View N more replies" stays and can be pressed
    } finally {
      loadingReplies.value = null
    }
  }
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
    <CommentComposer v-model="draft" :posting="posting" @submit="post(null)" />

    <div class="list" aria-live="polite">
      <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="3" :height="56" />

      <p
        v-else-if="list.loadedOnce.value && list.items.value.length === 0 && !list.error.value"
        class="empty"
      >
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
          <Transition name="reply-box">
            <CommentComposer
              v-if="replyTo?.id === root.id"
              :ref="setReplyComposer"
              v-model="replyDraft"
              :posting="posting"
              :reply-to="replyTo"
              @submit="post(replyTo)"
              @cancel="cancelReply"
            />
          </Transition>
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
              <Transition name="reply-box">
                <CommentComposer
                  v-if="replyTo?.id === reply.id"
                  :ref="setReplyComposer"
                  v-model="replyDraft"
                  :posting="posting"
                  :reply-to="replyTo"
                  @submit="post(replyTo)"
                  @cancel="cancelReply"
                />
              </Transition>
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
/* FIX-C0002-04: the reply box unfolds under the comment it answers. */
.reply-box-enter-active,
.reply-box-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}
.reply-box-enter-from,
.reply-box-leave-to {
  opacity: 0;
  transform: translateY(-4px);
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
