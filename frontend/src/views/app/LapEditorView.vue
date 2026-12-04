<script setup lang="ts">
/**
 * M0005 lap editor: title, toolbar (Save, Play!, Private/Published, History, +, Excel import, help),
 * the item list, keyboard shortcuts and the save policy (M0005-21 – 24, DEL-02, DEL-04, DB-05).
 */
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import HelpPopover from '@/components/editor/HelpPopover.vue'
import ImportErrors from '@/components/editor/ImportErrors.vue'
import ItemList from '@/components/editor/ItemList.vue'
import PlayHistoryModal from '@/components/modals/PlayHistoryModal.vue'
import { SIDEBAR_KEY } from '@/components/app/sidebarContext'
import { lapsApi, type Lap } from '@/api/laps'
import { useAppModals } from '@/composables/useAppModals'
import { useDialog } from '@/composables/useDialog'
import { onlyModalsChanged } from '@/lib/modalRoute'
import {
  backupDiffers,
  clearBackup,
  createDebouncedWriter,
  readBackup,
  writeBackup,
} from '@/composables/useLapBackup'
import { parseImportRows, readSpreadsheet } from '@/lib/excelImport'
import { charCount, MAX_ITEMS, TOO_MANY_ITEMS_MESSAGE } from '@/lib/itemTree'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { useLapsStore } from '@/stores/laps'
import { useModalStore } from '@/stores/modals'
import { useOverlayStore } from '@/stores/overlay'
import { ApiError } from '@/utils/api'

const DELETED_MESSAGE = "This lap doesn't exist or has been deleted."
const TITLE_MAX = 100

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const editor = useEditorStore()
const laps = useLapsStore()
const modals = useModalStore()
const overlay = useOverlayStore()
const dialog = useDialog()
const sidebar = inject(SIDEBAR_KEY, null)
const { openLap, openProfile } = useAppModals()

const scroller = ref<HTMLElement | null>(null)
const itemList = ref<InstanceType<typeof ItemList> | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const loadError = ref<string | null>(null)
const saving = ref(false)
const busy = ref(false)

const routeLapId = computed(() => (route.name === 'lap-edit' ? Number(route.params.lapId) : null))
/**
 * FIX-M0005-22: the screen is remounted for every lap, but the editor store still holds the lap that was open
 * before. Start in the loading state, so the first frame never shows that lap's title or items.
 */
const loading = ref(!(routeLapId.value !== null && editor.lapId === routeLapId.value && editor.keepOnNextMount))
const userId = computed(() => auth.user?.id ?? 0)
const published = computed(() => editor.visibility === 'PUBLISHED')
const hasItems = computed(() => editor.items.length > 0)
const sidebarHidden = computed(() => (sidebar ? !sidebar.isVisible() : false))
const statusText = computed(() => {
  if (loading.value) return 'Loading…'
  if (saving.value) return 'Saving…'
  if (editor.dirty) return 'Unsaved changes'
  return editor.isNew ? 'Not saved yet' : 'Saved'
})
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const mod = isMac ? '⌘' : 'Ctrl'

// --- loading ---

async function load() {
  loadError.value = null
  const id = routeLapId.value
  if (id === null) {
    editor.startNew()
    loading.value = false
    await offerRestore()
    return
  }
  // Just saved a new lap and moved to its address: keep the editor as it is (selection, undo).
  if (editor.lapId === id && editor.keepOnNextMount) {
    editor.keepOnNextMount = false
    loading.value = false
    return
  }
  loading.value = true
  try {
    editor.loadLap(await lapsApi.get(id))
    loading.value = false
    await offerRestore()
  } catch (e) {
    loading.value = false
    if (e instanceof ApiError && e.status === 404) {
      // DEL-02
      laps.forget(id)
      await dialog.alert(DELETED_MESSAGE)
      editor.skipLeaveGuard = true
      await router.replace('/app/laps/new')
      return
    }
    loadError.value = e instanceof Error ? e.message : 'Could not load this lap.'
  }
}

/** M0005-22: a backup left by a page that closed unexpectedly. */
async function offerRestore() {
  const backup = readBackup(userId.value, editor.lapId)
  if (!backup) return
  const meaningful = backup.title.trim() !== '' || backup.items.length > 0 || editor.lapId !== null
  if (!meaningful || !backupDiffers(backup, editor.snapshot())) {
    clearBackup(userId.value, editor.lapId)
    return
  }
  const choice = await dialog.choose(
    'Your last changes to this lap were not saved.\nDo you want to restore them?',
    [
      { label: 'Discard', value: 'discard', variant: 'secondary' },
      { label: 'Restore', value: 'restore', variant: 'primary' },
    ],
    { title: 'Restore unsaved changes?', dismissValue: 'discard' },
  )
  if (choice === 'restore') {
    editor.restore({ title: backup.title, items: backup.items }, backup.version)
    dialog.toast('Unsaved changes restored. Save to keep them.', { variant: 'info' })
  } else {
    clearBackup(userId.value, editor.lapId)
  }
}

// --- local backup (M0005-22) ---

const backupWriter = createDebouncedWriter(() => {
  if (editor.dirty && auth.user) writeBackup(userId.value, editor.lapId, editor.version, editor.snapshot())
})

// FIX-COM-02: the sign-in expired. Keep what was typed in the local backup right away (the editor offers to
// restore it after signing in again) and let the trip to sign-in pass without asking to save.
watch(
  () => auth.endedTimes,
  () => {
    backupWriter.cancel()
    if (editor.dirty && auth.user) writeBackup(auth.user.id, editor.lapId, editor.version, editor.snapshot())
    editor.skipLeaveGuard = true
  },
  { flush: 'sync' },
)

watch(
  () => [editor.title, editor.items],
  () => {
    if (loading.value) return
    if (editor.dirty) backupWriter.schedule()
    else {
      backupWriter.cancel()
      clearBackup(userId.value, editor.lapId)
    }
  },
)

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!editor.dirty) return
  backupWriter.flush()
  // M0005-21: the browser's own prompt is the only option here (4장 규칙 2 exception).
  event.preventDefault()
  event.returnValue = ''
}

// --- saving ---

/** After the first save of a new lap, move to its own address without reloading it. */
async function syncUrl() {
  if (route.name === 'lap-new' && editor.lapId !== null) {
    editor.keepOnNextMount = true
    editor.skipLeaveGuard = true
    await router.replace(`/app/laps/${editor.lapId}`)
  }
}

function applySaved(lap: Lap, wasNew: boolean) {
  backupWriter.cancel()
  clearBackup(userId.value, wasNew ? null : lap.id)
  clearBackup(userId.value, lap.id)
  editor.markSaved(lap)
  laps.upsert(lap)
}

/** M0005-03 / M0005-23. Returns true when the lap is saved. */
async function save(options: { navigate?: boolean } = {}): Promise<boolean> {
  if (saving.value) return false
  if (editor.invalidTimes.length > 0) {
    await dialog.alert('Some time limits are not valid. Use HH:MM:SS, up to 99:59:59.', {
      title: 'Check the time limits',
    })
    itemList.value?.scrollToKey(editor.invalidTimes[0]!)
    return false
  }
  saving.value = true
  const wasNew = editor.isNew
  try {
    const lap = wasNew
      ? await lapsApi.create(editor.title, editor.items)
      : await lapsApi.save(editor.lapId!, editor.title, editor.version, editor.items)
    applySaved(lap, wasNew)
    if (options.navigate !== false) await syncUrl()
    return true
  } catch (e) {
    return handleSaveError(e, options)
  } finally {
    saving.value = false
  }
}

async function handleSaveError(e: unknown, options: { navigate?: boolean }): Promise<boolean> {
  if (!(e instanceof ApiError)) throw e
  if (e.code === 'LAP_VERSION_CONFLICT') {
    // DB-05
    const reload = await dialog.confirm(e.message || 'This lap was changed elsewhere. Reload?', {
      title: 'This lap was changed elsewhere',
      confirmText: 'Reload',
      cancelText: 'Keep editing',
    })
    if (reload) await reloadFromServer()
    return false
  }
  if (e.status === 404 && editor.lapId !== null) {
    // DEL-04: keep what the user wrote.
    const deletedId = editor.lapId
    laps.forget(deletedId)
    const choice = await dialog.choose(
      'This lap has been deleted.',
      [
        { label: 'Discard', value: 'discard', variant: 'secondary' },
        { label: 'Save as a new lap', value: 'new', variant: 'primary' },
      ],
      { dismissValue: null },
    )
    if (choice === 'new') return saveAsNew(deletedId, options)
    if (choice === 'discard') {
      backupWriter.cancel()
      clearBackup(userId.value, deletedId)
      editor.skipLeaveGuard = true
      await router.replace('/app/laps/new')
    }
    return false
  }
  if (e.code === 'VALIDATION_FAILED' && e.fieldErrors.length > 0) {
    await dialog.alert(e.fieldErrors.map((f) => `${f.field}: ${f.message}`).join('\n'), {
      title: 'The lap could not be saved',
    })
    return false
  }
  await dialog.alert(e.message, { title: 'The lap could not be saved' })
  return false
}

async function saveAsNew(deletedId: number, options: { navigate?: boolean }): Promise<boolean> {
  saving.value = true
  try {
    const lap = await lapsApi.create(editor.title, editor.items)
    clearBackup(userId.value, deletedId)
    applySaved(lap, true)
    dialog.toast('Saved as a new lap.', { variant: 'success' })
    if (options.navigate !== false) {
      editor.keepOnNextMount = true
      editor.skipLeaveGuard = true
      await router.replace(`/app/laps/${lap.id}`)
    }
    return true
  } catch (e) {
    await dialog.alert(e instanceof Error ? e.message : 'The lap could not be saved.')
    return false
  } finally {
    saving.value = false
  }
}

async function reloadFromServer() {
  if (editor.lapId === null) return
  try {
    const lap = await lapsApi.get(editor.lapId)
    backupWriter.cancel()
    clearBackup(userId.value, lap.id)
    editor.loadLap(lap)
    laps.upsert(lap)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      await dialog.alert(DELETED_MESSAGE)
      editor.skipLeaveGuard = true
      await router.replace('/app/laps/new')
    }
  }
}

// --- leaving with unsaved changes (M0005-21) ---

async function confirmLeave(): Promise<boolean> {
  if (editor.skipLeaveGuard) {
    editor.skipLeaveGuard = false
    return true
  }
  if (!editor.dirty) return true
  const choice = await dialog.choose(
    'You have unsaved changes.',
    [
      { label: 'Cancel', value: 'cancel', variant: 'ghost' },
      { label: 'Discard', value: 'discard', variant: 'danger' },
      { label: 'Save', value: 'save', variant: 'primary' },
    ],
    { title: 'Leave this lap?', dismissValue: 'cancel' },
  )
  if (choice === 'save') return save({ navigate: false })
  if (choice === 'discard') {
    backupWriter.cancel()
    clearBackup(userId.value, editor.lapId)
    return true
  }
  return false
}

onBeforeRouteLeave(confirmLeave)
// Opening or closing a profile / lap modal only changes `?m=` (COM-06): that is not leaving the lap.
onBeforeRouteUpdate((to, from) => (onlyModalsChanged(to, from) ? true : confirmLeave()))

// --- toolbar actions ---

/** M0005-04 */
async function play() {
  if (!hasItems.value) return
  if (editor.dirty || editor.isNew) {
    const choice = await dialog.choose(
      'Save your changes before playing?',
      [
        { label: 'Cancel', value: 'cancel', variant: 'ghost' },
        { label: 'Save and play', value: 'save', variant: 'primary' },
      ],
      { title: 'Unsaved changes', dismissValue: 'cancel' },
    )
    if (choice !== 'save' || !(await save({ navigate: false }))) return
  }
  editor.skipLeaveGuard = true
  await router.push(`/app/laps/${editor.lapId}/play`)
}

/** M0005-05, D-11: applied at once, separately from Save. */
async function toggleVisibility() {
  if (busy.value) return
  if (editor.isNew || editor.dirty) {
    const choice = await dialog.choose(
      'Save the lap before changing who can see it.',
      [
        { label: 'Cancel', value: 'cancel', variant: 'ghost' },
        { label: 'Save', value: 'save', variant: 'primary' },
      ],
      { title: 'Unsaved changes', dismissValue: 'cancel' },
    )
    if (choice !== 'save' || !(await save({ navigate: false }))) return
  }
  const next = published.value ? 'PRIVATE' : 'PUBLISHED'
  const ok =
    next === 'PUBLISHED'
      ? await dialog.confirm(
          'This lap will be shown in the Community and your followers will be notified.',
          { title: 'Publish this lap?', confirmText: 'Publish' },
        )
      : await dialog.confirm(
          'This lap will be removed from the Community. Likes, comments and downloads are kept and come back if you publish it again.',
          { title: 'Make this lap private?', confirmText: 'Make private' },
        )
  if (!ok) {
    await syncUrl()
    return
  }
  busy.value = true
  try {
    const res = await lapsApi.setVisibility(editor.lapId!, next)
    editor.setVisibility(res.visibility)
    laps.patch(editor.lapId!, { visibility: res.visibility, publishedAt: res.publishedAt })
    dialog.toast(res.visibility === 'PUBLISHED' ? 'Published to the Community.' : 'The lap is private now.', {
      variant: 'success',
    })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      laps.forget(editor.lapId!)
      await dialog.alert(DELETED_MESSAGE)
      editor.skipLeaveGuard = true
      await router.replace('/app/laps/new')
      return
    }
    await dialog.alert(e instanceof Error ? e.message : 'Could not change the visibility.')
  } finally {
    busy.value = false
  }
  await syncUrl()
}

/**
 * FIX-M0005-09: saving a published lap changes only this working copy; this separate step shows the saved
 * version in the Community. Likes, comments and downloads stay.
 */
async function republish() {
  if (busy.value || !published.value) return
  if (editor.dirty) {
    const choice = await dialog.choose(
      'Save your changes before updating the published lap.',
      [
        { label: 'Cancel', value: 'cancel', variant: 'ghost' },
        { label: 'Save', value: 'save', variant: 'primary' },
      ],
      { title: 'Unsaved changes', dismissValue: 'cancel' },
    )
    if (choice !== 'save' || !(await save({ navigate: false }))) return
  }
  if (!editor.hasUnpublishedChanges) return
  const ok = await dialog.confirm(
    'Everyone in the Community will see the version you saved.\nLikes, comments and downloads stay, and your followers will be notified.',
    { title: 'Update the published lap?', confirmText: 'Update' },
  )
  if (!ok) return
  busy.value = true
  try {
    const lap = await lapsApi.republish(editor.lapId!)
    editor.setUnpublishedChanges(lap.hasUnpublishedChanges)
    dialog.toast('The Community now shows your latest version.', { variant: 'success' })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      laps.forget(editor.lapId!)
      await dialog.alert(DELETED_MESSAGE)
      editor.skipLeaveGuard = true
      await router.replace('/app/laps/new')
      return
    }
    await dialog.alert(e instanceof Error ? e.message : 'Could not update the published lap.')
  } finally {
    busy.value = false
  }
}

/** M0005-06 → P0001. Only for a lap that has been saved. */
function openHistory() {
  if (editor.isNew || editor.lapId === null) return
  const lapId = editor.lapId
  const title = editor.title.trim() || 'New Lap'
  const opened = modals.open(
    PlayHistoryModal,
    {
      lapId,
      // Deleted elsewhere: close the history; unsaved edits are handled by Save (DEL-04).
      onLapMissing: () => {
        modals.close(opened.id)
        laps.forget(lapId)
        void dialog.alert('This lap has been deleted.')
      },
    },
    { title: `History of "${title}"`, size: 'md' },
  )
}

/** M0005-07 */
async function addItem() {
  if (editor.addItem() === null) await dialog.alert(TOO_MANY_ITEMS_MESSAGE)
}

function onTitleInput(event: Event) {
  const el = event.target as HTMLInputElement
  let value = el.value
  if (charCount(value) > TITLE_MAX) {
    value = [...value].slice(0, TITLE_MAX).join('')
    el.value = value
  }
  editor.setTitle(value)
}

// --- Excel import (M0005-08) ---

async function chooseFile() {
  if (editor.isFull) {
    await dialog.alert(TOO_MANY_ITEMS_MESSAGE)
    return
  }
  fileInput.value?.click()
}

async function onFileChosen() {
  const input = fileInput.value
  const file = input?.files?.[0]
  if (!input || !file) return
  input.value = ''
  let rows
  try {
    rows = await readSpreadsheet(file)
  } catch (e) {
    await dialog.alert(e instanceof Error ? e.message : 'This file could not be read.', { title: 'Import failed' })
    return
  }
  const result = parseImportRows(rows)
  if (!result.ok) {
    modals.open(ImportErrors, { fileName: file.name, errors: result.errors }, { title: 'Could not import', size: 'md' })
    return
  }
  const count = result.items.length
  let mode: 'append' | 'replace' = 'replace'
  if (hasItems.value) {
    const choice = await dialog.choose(
      `Add ${count} item${count === 1 ? '' : 's'} from ${file.name} after the current items, or replace them?`,
      [
        { label: 'Cancel', value: 'cancel', variant: 'ghost' },
        { label: 'Replace', value: 'replace', variant: 'secondary' },
        { label: 'Append', value: 'append', variant: 'primary' },
      ],
      { title: 'Import items', dismissValue: 'cancel' },
    )
    if (choice !== 'append' && choice !== 'replace') return
    mode = choice
  }
  if (mode === 'append' && editor.items.length + count > MAX_ITEMS) {
    await dialog.alert(
      `${TOO_MANY_ITEMS_MESSAGE} This lap has ${editor.items.length} and the file has ${count}.`,
    )
    return
  }
  editor.importItems(result.items, mode)
  dialog.toast(`Imported ${count} item${count === 1 ? '' : 's'}.`, { variant: 'success' })
}

// --- keyboard (M0005-15, 17, 18, 19) ---

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing || overlay.isOpen || loading.value) return
  const modKey = event.metaKey || event.ctrlKey
  const key = event.key.toLowerCase()
  const target = event.target as HTMLElement
  const typing = !!target.closest?.('input, textarea, select, [contenteditable="true"]')

  if (modKey && key === 's') {
    event.preventDefault()
    void save()
    return
  }
  if (typing) {
    if (event.key === 'Escape') target.blur()
    return
  }
  if (target.closest?.('[role="dialog"], [role="menu"]')) return

  const selected = editor.selection.length > 0
  if (modKey && key === 'z') {
    event.preventDefault()
    if (event.shiftKey) editor.redo()
    else editor.undo()
  } else if (modKey && key === 'y') {
    event.preventDefault()
    editor.redo()
  } else if (modKey && key === 'a' && hasItems.value) {
    event.preventDefault()
    editor.selectAll()
  } else if (modKey && key === 'c' && selected) {
    event.preventDefault()
    const n = editor.copySelected()
    dialog.toast(`Copied ${n} item${n === 1 ? '' : 's'}.`, { duration: 1500 })
  } else if (modKey && key === 'v' && editor.clipboard.length > 0) {
    event.preventDefault()
    if (!editor.paste()) void dialog.alert(TOO_MANY_ITEMS_MESSAGE)
  } else if ((event.key === 'Backspace' || event.key === 'Delete') && selected) {
    event.preventDefault()
    editor.deleteSelected()
  } else if (event.key === 'Tab' && selected) {
    event.preventDefault()
    if (event.shiftKey) editor.outdentSelected()
    else editor.indentSelected()
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!hasItems.value) return
    event.preventDefault()
    editor.moveSelection(event.key === 'ArrowDown' ? 1 : -1, event.shiftKey)
    const last = editor.selection.at(-1)
    if (last) itemList.value?.scrollToKey(last)
  } else if (event.key === 'Escape' && selected) {
    editor.clearSelection()
  }
}

function onBackgroundClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (!target.closest('.item-card, button, input, textarea, [data-no-select]')) editor.clearSelection()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
  editor.registerLeaveGuard(confirmLeave)
  void load()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
  editor.registerLeaveGuard(null)
  backupWriter.cancel()
})
</script>

<template>
  <div ref="scroller" class="editor-screen" @click="onBackgroundClick">
    <div v-if="loading" class="load-bar" role="progressbar" aria-label="Loading lap" />
    <div class="editor" :class="{ 'with-toggle': sidebarHidden }">
      <header class="header">
        <!-- FIX-M0005-11: who can see it sits small above the title; the work buttons stay below it. -->
        <div class="meta-row" :class="{ hidden: loading }">
          <button
            type="button"
            class="btn btn-sm visibility"
            :class="published ? 'is-published' : 'btn-secondary'"
            :disabled="busy || loading"
            :aria-label="published ? 'Published — click to make private' : 'Private — click to publish'"
            @click="toggleVisibility"
          >
            <AppIcon :name="published ? 'globe' : 'lock'" :size="14" />
            {{ published ? 'Published' : 'Private' }}
          </button>
          <Transition name="fade">
            <span v-if="published && editor.hasUnpublishedChanges" class="unpublished">
              <span class="unpublished-text">Saved changes aren't in the Community yet</span>
              <button type="button" class="btn btn-sm btn-secondary republish" :disabled="busy" @click="republish">
                <AppIcon name="refresh" :size="14" /> Update published
              </button>
            </span>
          </Transition>
        </div>
        <!-- FIX-M0005-22: a moving "…" stands in for the title until the lap has arrived. -->
        <p v-if="loading" class="title-loading" role="status">
          Loading<span class="dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
        </p>
        <input
          v-else
          :value="editor.title"
          class="title-input"
          :maxlength="TITLE_MAX"
          placeholder="Make your own laps"
          aria-label="Lap title"
          spellcheck="false"
          autocomplete="off"
          :disabled="loading"
          @input="onTitleInput"
          @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
        />
        <!-- FIX-C0002-01: where a downloaded lap came from, as C0002 shows it (C0002-07). -->
        <p v-if="editor.source && !loading" class="source">
          <AppIcon name="copy" :size="14" />
          <template v-if="editor.source.available">
            Based on
            <button type="button" class="link" @click="openLap(editor.source.lapId!, editor.source.title ?? 'Lap')">
              "{{ editor.source.title }}"
            </button>
            by
            <button type="button" class="link" @click="openProfile(editor.source.username ?? '')">
              @{{ editor.source.username }}
            </button>
          </template>
          <template v-else>Based on a lap that's no longer available</template>
        </p>
        <div class="actions">
          <span class="status" :class="{ dirty: editor.dirty, saving }" role="status" aria-live="polite">
            <span class="status-dot" />
            {{ statusText }}
          </span>
          <div class="actions-main">
            <button
              type="button"
              class="btn btn-ghost"
              :disabled="editor.isNew"
              :title="editor.isNew ? 'Save the lap to see its play history' : 'Play history'"
              @click="openHistory"
            >
              <AppIcon name="history" :size="16" /> History
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="saving || loading"
              :title="`Save (${mod} S)`"
              @click="save()"
            >
              <AppIcon name="save" :size="16" /> Save
            </button>
            <span class="play-wrap" :title="hasItems ? 'Play this lap' : 'Add at least one item to play'">
              <button type="button" class="btn btn-primary play" :disabled="!hasItems || loading" @click="play">
                <AppIcon name="play" :size="18" /> Play!
              </button>
            </span>
          </div>
        </div>
      </header>

      <!-- FIX-M0005-12: Import and the help marks stay here; only Add item and the count follow the scroll. -->
      <div class="tools">
        <button type="button" class="btn btn-ghost" :disabled="loading" @click="chooseFile">
          <AppIcon name="upload" :size="16" /> Import from Excel
        </button>
        <HelpPopover topic="excel" />
        <input
          ref="fileInput"
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @change="onFileChosen"
        />
        <span class="tools-end"><HelpPopover topic="shortcuts" /></span>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-secondary add" :disabled="loading" @click="addItem">
          <AppIcon name="plus" :size="16" /> Add item
        </button>
        <span v-if="!loading" class="count" :class="{ full: editor.isFull }">{{ editor.items.length }} / {{ MAX_ITEMS }}</span>
      </div>

      <div v-if="loading" class="skeletons" aria-busy="true">
        <div v-for="n in 4" :key="n" class="skeleton-card" />
      </div>

      <div v-else-if="loadError" class="state error">
        <p>{{ loadError }}</p>
        <button type="button" class="btn btn-secondary" @click="load">Try again</button>
      </div>

      <template v-else>
        <div v-if="!hasItems" class="state empty">
          <div class="empty-icon"><AppIcon name="list" :size="28" /></div>
          <p class="empty-title">Add an item with + or import from Excel</p>
          <p class="empty-text">Each item gets its own time limit. Play the lap to see if you finish in time.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" @click="addItem">
              <AppIcon name="plus" :size="16" /> Add item
            </button>
            <button type="button" class="btn btn-secondary" @click="chooseFile">
              <AppIcon name="upload" :size="16" /> Import from Excel
            </button>
          </div>
        </div>
        <ItemList v-else ref="itemList" :scroller="scroller" @too-many="dialog.alert(TOO_MANY_ITEMS_MESSAGE)" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.editor-screen {
  height: 100%;
  overflow-y: auto;
  scroll-padding: var(--space-16);
}
.editor {
  max-width: 920px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-6) var(--space-16);
}
.editor.with-toggle {
  padding-left: calc(var(--space-6) + 40px);
}
.header {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  min-height: 32px;
}
.btn-sm {
  height: 30px;
  padding: 0 var(--space-3);
  font-size: var(--font-size-xs);
}
.unpublished {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-xs);
  color: var(--color-warning);
}
.unpublished-text::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 6px;
  border-radius: 50%;
  background: currentColor;
  vertical-align: middle;
}
.title-input {
  width: 100%;
  padding: var(--space-1) 0;
  border: none;
  background: transparent;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.02em;
  line-height: var(--line-height-tight);
}
/* FIX-M0005-22 */
.title-loading {
  margin: 0;
  padding: var(--space-1) 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.02em;
  line-height: var(--line-height-tight);
  color: var(--color-gray-300);
}
.dots span {
  animation: dot-blink 1.2s infinite both;
}
.dots span:nth-child(2) {
  animation-delay: 0.2s;
}
.dots span:nth-child(3) {
  animation-delay: 0.4s;
}
@keyframes dot-blink {
  0%,
  80%,
  100% {
    opacity: 0.2;
  }
  40% {
    opacity: 1;
  }
}
.load-bar {
  position: sticky;
  top: 0;
  z-index: 4;
  height: 3px;
  margin-bottom: -3px;
  overflow: hidden;
  background: color-mix(in srgb, var(--color-primary) 15%, transparent);
}
.load-bar::after {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 35%;
  border-radius: 2px;
  background: var(--color-primary);
  animation: load-slide 1s var(--ease-standard) infinite;
}
@keyframes load-slide {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(300%);
  }
}
.meta-row.hidden {
  visibility: hidden;
}
.title-input::placeholder {
  color: var(--color-gray-300);
}
.title-input:focus {
  outline: none;
  box-shadow: none;
}
.source {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.source .link {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}
.source .link:hover {
  text-decoration: underline;
}
/* FIX-M0005-05: the buttons always sit on their own row below the title, so typing never moves them. */
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: var(--space-2);
}
.actions-main {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* FIX-M0005-10: History and Play! stay faded and unclickable while unavailable, without the "not allowed" cursor. */
.actions-main .btn:disabled {
  cursor: default;
}
.status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 9rem;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  white-space: nowrap;
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-success);
  transition: background-color var(--duration-normal) var(--ease-standard);
}
.status.dirty .status-dot {
  background: var(--color-warning);
}
.status.saving .status-dot {
  background: var(--color-info);
  animation: pulse 1s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    opacity: 0.3;
  }
}
.visibility.is-published {
  background: var(--color-success-soft);
  color: var(--color-success);
  border-color: color-mix(in srgb, var(--color-success) 30%, transparent);
}
/* FIX-M0005-11: Play! is the main action. */
.play {
  height: 44px;
  padding: 0 var(--space-6);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  box-shadow: 0 8px 20px -8px color-mix(in srgb, var(--color-primary) 70%, transparent);
}
.play:disabled {
  box-shadow: none;
}
.play-wrap {
  display: inline-flex;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.toolbar {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-4);
  padding: var(--space-2) 0;
  background: color-mix(in srgb, var(--color-bg) 88%, transparent);
  backdrop-filter: blur(6px);
}
.tools {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-top: var(--space-6);
}
.tools .btn {
  height: 36px;
  white-space: nowrap;
}
.tools-end {
  margin-left: auto;
}
.toolbar .btn {
  height: 36px;
  white-space: nowrap;
}
.count {
  margin-left: auto;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.count.full {
  color: var(--color-danger);
  font-weight: var(--font-weight-semibold);
}
.skeletons {
  display: grid;
  gap: var(--space-2);
}
.skeleton-card {
  height: 52px;
  border-radius: var(--radius-md);
  background: linear-gradient(90deg, var(--color-gray-100), var(--color-gray-50), var(--color-gray-100));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
.state {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-16) var(--space-6);
  border: 2px dashed var(--color-border);
  border-radius: var(--radius-xl);
  text-align: center;
}
.state.error p {
  color: var(--color-danger);
}
.empty-icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: var(--radius-lg);
  background: var(--color-primary-soft);
  color: var(--color-primary);
}
.empty-title {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}
.empty-text {
  max-width: 420px;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
  margin-top: var(--space-2);
}
.state.empty {
  animation: fade-in var(--duration-slow) var(--ease-standard);
}
@keyframes fade-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}

@media (max-width: 900px) {
  .editor,
  .editor.with-toggle {
    padding: var(--space-16) var(--space-4) var(--space-12);
  }
}
@media (max-width: 640px) {
  .title-input {
    font-size: var(--font-size-xl);
  }
  .actions {
    width: 100%;
  }
  .actions .btn {
    flex: 1 1 auto;
    padding: 0 var(--space-3);
  }
  .status {
    width: 100%;
  }
  .play-wrap {
    flex: 1 1 auto;
  }
  .play-wrap .btn {
    width: 100%;
  }
  .toolbar {
    flex-wrap: wrap;
    gap: var(--space-1);
  }
  .toolbar .btn {
    padding: 0 var(--space-3);
  }
}
</style>
