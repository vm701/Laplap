<script setup lang="ts">
/**
 * M0006 Play: covers the whole app (no sidebar, not the browser's Fullscreen API, M0006-01).
 * Loading → 3·2·1 countdown (M0006-02) → items in play order (M0006-03–09) → Finish (M0006-11/12).
 * The timer itself is `PlaySession` (lib/playSession.ts); this view only drives it with animation frames
 * and saves the result: FINISHED as soon as the Finish screen opens, corrections on the way out, and
 * ENDED_EARLY when the play is left before the end (M0006-10).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlayResultList, { type ResultRow } from '@/components/play/PlayResultList.vue'
import PlayStage from '@/components/play/PlayStage.vue'
import { lapsApi } from '@/api/laps'
import { playsApi } from '@/api/plays'
import { useDialog } from '@/composables/useDialog'
import {
  PlaySession,
  toggleResult,
  toPlayItems,
  type PlayItem,
  type PlayStatus,
  type PlayView as SessionView,
} from '@/lib/playSession'
import { useLapsStore } from '@/stores/laps'
import { useOverlayStore } from '@/stores/overlay'
import { ApiError } from '@/utils/api'
import { formatDuration } from '@/utils/time'

type Stage = 'loading' | 'error' | 'countdown' | 'playing' | 'finish'

const DELETED_MESSAGE = "This lap doesn't exist or has been deleted."
const COUNTDOWN_MS = 3000

const route = useRoute()
const router = useRouter()
const dialog = useDialog()
const laps = useLapsStore()
const overlay = useOverlayStore()

const lapId = Number(route.params.lapId)
const stage = ref<Stage>('loading')
const loadError = ref<string | null>(null)
const title = ref('')
const items = shallowRef<PlayItem[]>([])
const view = shallowRef<SessionView | null>(null)
const countdown = ref(3)
const stageRef = ref<InstanceType<typeof PlayStage> | null>(null)

// Finish screen
const rows = shallowRef<ResultRow[]>([])
const playId = ref<number | null>(null)
const saving = ref(false)
const saveError = ref<string | null>(null)
/** Results changed on the Finish screen and not sent yet (M0006-12). */
const dirty = ref(false)

let session: PlaySession | null = null
let startedAt: Date | null = null
let countdownStart = 0
let frame = 0
/** The page may be left without asking (set right before navigating away). */
let leaving = false
/** A 404 while saving already sent the user to a new lap. */
let redirected = false
let wakeLock: WakeLockSentinel | null = null

const currentItem = computed(() => (view.value ? items.value[view.value.index] : undefined))
const summary = computed(() => {
  let done = 0
  let failed = 0
  for (const r of rows.value) {
    if (r.result === 'DONE') done++
    else if (r.result === 'FAILED') failed++
  }
  return { done, failed, empty: rows.value.length - done - failed }
})
const totals = computed(() => ({
  actual: rows.value.reduce((sum, r) => sum + (r.actualSec ?? 0), 0),
  planned: rows.value.reduce((sum, r) => sum + r.plannedSec, 0),
}))
const endedEarly = computed(() => view.value?.status === 'ENDED_EARLY')

// --- loading ---

async function load() {
  stage.value = 'loading'
  loadError.value = null
  try {
    const lap = await lapsApi.get(lapId)
    if (lap.items.length === 0) {
      dialog.toast('Add at least one item to play this lap.', { variant: 'info' })
      leaving = true
      await router.replace(`/app/laps/${lapId}`)
      return
    }
    title.value = lap.title
    items.value = toPlayItems(lap.items)
    session = new PlaySession(items.value)
    startCountdown()
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      // DEL-02
      laps.forget(lapId)
      await dialog.alert(DELETED_MESSAGE)
      leaving = true
      await router.replace('/app/laps/new')
      return
    }
    loadError.value = e instanceof Error ? e.message : 'Could not load this lap.'
    stage.value = 'error'
  }
}

// --- frame loop (M0006-06: always computed from timestamps) ---

function startCountdown() {
  stage.value = 'countdown'
  countdown.value = 3
  countdownStart = performance.now()
  void requestWakeLock()
  loop()
}

function loop() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(onFrame)
}

function onFrame() {
  const now = performance.now()
  if (stage.value === 'countdown') {
    const left = COUNTDOWN_MS - (now - countdownStart)
    if (left > 0) {
      countdown.value = Math.ceil(left / 1000)
    } else {
      const playStart = countdownStart + COUNTDOWN_MS
      startedAt = new Date(Date.now() - (now - playStart))
      session?.start(playStart)
      stage.value = 'playing'
      refresh(now)
    }
  } else if (stage.value === 'playing') {
    refresh(now)
  }
  if (stage.value === 'countdown' || stage.value === 'playing') loop()
}

/** Re-renders only when something visible changed; the progress bar moves every frame. */
function refresh(now = performance.now()) {
  if (!session) return
  session.tick(now)
  const next = session.view(now)
  const prev = view.value
  if (
    !prev ||
    prev.index !== next.index ||
    prev.displaySec !== next.displaySec ||
    prev.paused !== next.paused ||
    prev.inGrace !== next.inGrace ||
    prev.warning !== next.warning ||
    prev.phase !== next.phase ||
    prev.autoAdvances !== next.autoAdvances
  ) {
    view.value = next
  }
  stageRef.value?.setProgress(next.progress)
  if (next.phase === 'finished' && stage.value === 'playing') void enterFinish()
}

function onVisibilityChange() {
  if (document.visibilityState !== 'visible') return
  // A background tab gets no animation frames: catch up at once, then keep the screen awake again.
  if (stage.value === 'playing') refresh()
  if (stage.value === 'countdown' || stage.value === 'playing') {
    void requestWakeLock()
    loop()
  }
}

// --- controls ---

function act(fn: (s: PlaySession, now: number) => void) {
  if (!session || stage.value !== 'playing') return
  fn(session, performance.now())
  refresh()
}

const mark = (result: 'DONE' | 'FAILED') => act((s, now) => s.mark(result, now))
const prev = () => act((s, now) => s.prev(now))
const next = () => act((s, now) => s.next(now))
const toggle = () => act((s, now) => s.togglePause(now))

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing || overlay.isOpen || stage.value !== 'playing') return
  if (event.metaKey || event.ctrlKey || event.altKey) return
  // A focused button keeps its own Space / arrow behavior (keyboard users).
  const target = event.target as HTMLElement | null
  if (target?.closest('button, input, textarea, select, a')) return
  if (event.key === ' ') {
    event.preventDefault()
    toggle()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    next()
  }
}

// --- wake lock (keeps the screen on during a play where supported) ---

async function requestWakeLock() {
  if (!('wakeLock' in navigator) || wakeLock) return
  try {
    const lock = await navigator.wakeLock.request('screen')
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = null
    })
    wakeLock = lock
  } catch {
    // Not allowed (e.g. battery saver): the play works the same without it.
  }
}

function releaseWakeLock() {
  void wakeLock?.release().catch(() => undefined)
  wakeLock = null
}

// --- saving ---

function snapshotRows(): ResultRow[] {
  if (!session) return []
  const played = session.toSnapshot()
  return played.map((p, i) => ({ ...p, label: (items.value[i] as PlayItem).label }))
}

/**
 * Stores the play (POST). Returns true when saved. A lap deleted meanwhile (404) cannot keep its history:
 * the user is told and sent to a new lap.
 */
async function savePlay(status: PlayStatus): Promise<boolean> {
  if (!session || !startedAt) return true
  if (playId.value !== null) return true
  saving.value = true
  saveError.value = null
  try {
    const saved = await playsApi.create(lapId, status, startedAt.toISOString(), session.toSnapshot())
    playId.value = saved.id
    return true
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      laps.forget(lapId)
      await dialog.alert('This lap has been deleted, so this play could not be saved.')
      leaving = true
      redirected = true
      await router.replace('/app/laps/new')
      return false
    }
    saveError.value = e instanceof Error ? e.message : 'Could not save this play.'
    return false
  } finally {
    saving.value = false
  }
}

/** M0006-12: corrections made on the Finish screen. */
async function saveCorrections(): Promise<boolean> {
  if (!dirty.value || playId.value === null) return true
  saving.value = true
  saveError.value = null
  try {
    await playsApi.updateResults(
      playId.value,
      rows.value.map((r) => r.result),
    )
    dirty.value = false
    return true
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      // The play or its lap was deleted elsewhere: nothing left to correct.
      dirty.value = false
      return true
    }
    saveError.value = e instanceof Error ? e.message : 'Could not save your changes.'
    return false
  } finally {
    saving.value = false
  }
}

/** Shows the Finish screen; after the last item it saves at once (M0006-12). */
async function enterFinish(save = true) {
  cancelAnimationFrame(frame)
  releaseWakeLock()
  stage.value = 'finish'
  rows.value = snapshotRows()
  view.value = session?.view(performance.now()) ?? null
  await nextTick()
  // M0006-12: save first, so nothing is lost if the page closes on the Finish screen.
  if (save) await savePlay(endedEarly.value ? 'ENDED_EARLY' : 'FINISHED')
}

function toggleRow(index: number, result: 'DONE' | 'FAILED') {
  const row = rows.value[index]
  if (!row || !session) return
  const value = toggleResult(row.result, result)
  session.setResult(index, value)
  rows.value = rows.value.map((r, i) => (i === index ? { ...r, result: value } : r))
  dirty.value = true
}

// --- leaving ---

/**
 * Before the end: confirm, then store what was played as ENDED_EARLY (M0006-10).
 * Returns true when the page may be left.
 */
async function endEarly(): Promise<boolean> {
  if (stage.value === 'countdown') {
    // Nothing has been played yet: there is nothing to keep.
    cancelAnimationFrame(frame)
    return true
  }
  if (stage.value !== 'playing' || !session) return true
  const wasPaused = view.value?.paused ?? false
  if (!wasPaused) toggle()
  const ok = await dialog.confirm('Your results so far will be saved to the play history.', {
    title: 'End this play?',
    confirmText: 'End play',
    cancelText: 'Keep playing',
  })
  if (!ok) {
    if (!wasPaused) toggle()
    return false
  }
  session.endEarly(performance.now())
  // If saving fails and the user stays, the results are shown on the Finish screen with a retry.
  await enterFinish(false)
  return saveBeforeLeaving('ENDED_EARLY')
}

/** Saves (with a retry choice on failure). Returns true when the page may be left. */
async function saveBeforeLeaving(status: PlayStatus): Promise<boolean> {
  for (;;) {
    const saved = (await savePlay(status)) && (await saveCorrections())
    if (saved || redirected) return true
    const choice = await dialog.choose(
      saveError.value ?? 'Could not save this play.',
      [
        { label: 'Leave without saving', value: 'leave', variant: 'danger' },
        { label: 'Try again', value: 'retry', variant: 'primary' },
      ],
      { title: 'Not saved', dismissValue: 'stay' },
    )
    if (choice === 'leave') return true
    if (choice !== 'retry') return false
  }
}

async function confirmLeave(): Promise<boolean> {
  if (leaving) return true
  if (stage.value === 'countdown' || stage.value === 'playing') return endEarly()
  if (stage.value === 'finish') return saveBeforeLeaving(endedEarly.value ? 'ENDED_EARLY' : 'FINISHED')
  return true
}

/** ← (top right): back to the editor (M0006-10, M0006-11). */
async function back() {
  if (!(await confirmLeave()) || redirected) return
  leaving = true
  await router.push(`/app/laps/${lapId}`)
}

// Leaving in any other way (browser back, a link) ends the play the same way as ←.
onBeforeRouteLeave(async () => {
  if (leaving) return true
  const ok = await confirmLeave()
  if (redirected) return false
  if (ok) leaving = true
  return ok
})

function onBeforeUnload(event: BeforeUnloadEvent) {
  const unsaved =
    stage.value === 'countdown' ||
    stage.value === 'playing' ||
    (stage.value === 'finish' && (playId.value === null || dirty.value))
  if (!unsaved || leaving) return
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
  document.addEventListener('visibilitychange', onVisibilityChange)
  void load()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  releaseWakeLock()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <main class="play" :class="`stage-${stage}`">
    <header class="top">
      <p class="lap-title" :title="title">{{ title }}</p>
      <p v-if="view && stage === 'playing'" class="progress" aria-live="polite">
        {{ view.index + 1 }} / {{ view.total }}
      </p>
      <button
        type="button"
        class="btn btn-ghost back"
        :title="stage === 'finish' ? 'Back to the editor' : 'End this play'"
        :disabled="saving"
        @mousedown.prevent
        @click="back"
      >
        <AppIcon name="back" :size="18" />
        <span>{{ stage === 'finish' ? 'Back' : 'End' }}</span>
      </button>
    </header>

    <section v-if="stage === 'loading'" class="center" aria-busy="true">
      <div class="spinner" aria-hidden="true" />
      <p class="muted">Loading…</p>
    </section>

    <section v-else-if="stage === 'error'" class="center">
      <p class="error-text">{{ loadError }}</p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </section>

    <section v-else-if="stage === 'countdown'" class="center countdown" aria-live="assertive">
      <Transition name="count" mode="out-in">
        <span :key="countdown" class="count">{{ countdown }}</span>
      </Transition>
      <p class="muted">Get ready · {{ items.length }} {{ items.length === 1 ? 'item' : 'items' }}</p>
    </section>

    <section v-else-if="stage === 'playing' && view && currentItem" class="stage-wrap">
      <PlayStage
        ref="stageRef"
        :item="currentItem"
        :view="view"
        @mark="mark"
        @prev="prev"
        @next="next"
        @toggle="toggle"
      />
    </section>

    <section v-else-if="stage === 'finish'" class="finish">
      <div class="finish-inner">
        <div class="finish-head">
          <p class="eyebrow">{{ endedEarly ? 'Ended early' : 'Finished' }}</p>
          <h1 class="finish-title">{{ endedEarly ? 'Play ended early' : 'Lap complete!' }}</h1>
          <p class="stats">
            <span class="stat done">✓ {{ summary.done }}</span>
            <span class="stat failed">✕ {{ summary.failed }}</span>
            <span class="stat empty">– {{ summary.empty }}</span>
            <span class="stat total">
              <AppIcon name="timer" :size="14" />
              {{ formatDuration(totals.actual) }} / {{ formatDuration(totals.planned) }}
            </span>
          </p>
          <p class="save-state" :class="{ error: saveError }" aria-live="polite">
            <template v-if="saving">Saving…</template>
            <template v-else-if="saveError">
              {{ saveError }}
              <button
                type="button"
                class="btn btn-secondary retry"
                @click="playId === null ? savePlay(endedEarly ? 'ENDED_EARLY' : 'FINISHED') : saveCorrections()"
              >
                Try again
              </button>
            </template>
            <template v-else-if="dirty">Changes are saved when you leave.</template>
            <template v-else-if="playId !== null">Saved to the play history.</template>
          </p>
          <p class="hint muted">Tap ✓ or ✕ to fix a result. Tap it again to clear it.</p>
        </div>
        <div class="finish-list">
          <PlayResultList :rows="rows" editable @toggle="toggleRow" />
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.play {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-sidebar) + 1);
  display: grid;
  grid-template-rows: auto 1fr;
  background: var(--color-bg);
  color: var(--color-text);
}
.top {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}
.lap-title {
  min-width: 0;
  overflow: hidden;
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.progress {
  padding: 2px 12px;
  border-radius: var(--radius-full);
  background: var(--color-surface-sunken);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
}
.back {
  grid-column: 3;
  justify-self: end;
  gap: var(--space-1);
}
.center {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--space-4);
  text-align: center;
}
.muted {
  color: var(--color-text-muted);
}
.error-text {
  color: var(--color-danger);
}
.spinner {
  width: 32px;
  height: 32px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-full);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.count {
  display: block;
  font-family: var(--font-mono);
  font-size: clamp(6rem, 22vw, 12rem);
  font-weight: var(--font-weight-bold);
  line-height: 1;
  color: var(--color-primary);
}
.count-enter-active {
  transition:
    transform 360ms var(--ease-emphasized),
    opacity 200ms var(--ease-standard);
}
.count-leave-active {
  transition:
    transform 200ms var(--ease-exit),
    opacity 200ms var(--ease-exit);
}
.count-enter-from {
  opacity: 0;
  transform: scale(0.4);
}
.count-leave-to {
  opacity: 0;
  transform: scale(1.6);
}
.stage-wrap {
  min-height: 0;
}
.finish {
  min-height: 0;
  overflow-y: auto;
}
.finish-inner {
  display: grid;
  gap: var(--space-6);
  max-width: 820px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-4) var(--space-12);
  animation: rise var(--duration-slow) var(--ease-standard);
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}
.finish-head {
  display: grid;
  gap: var(--space-2);
}
.eyebrow {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-primary);
}
.finish-title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
}
.stat.done {
  background: var(--color-success-soft);
  color: var(--color-success);
}
.stat.failed {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.stat.empty,
.stat.total {
  background: var(--color-surface-sunken);
  color: var(--color-text-muted);
}
.save-state {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 1.5em;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.save-state.error {
  color: var(--color-danger);
}
.retry {
  height: 30px;
  padding: 0 var(--space-3);
}
.hint {
  font-size: var(--font-size-sm);
}
.finish-list {
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}
</style>
