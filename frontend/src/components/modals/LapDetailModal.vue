<script setup lang="ts">
/**
 * Lap detail shell: loads the lap, then shows C0001 (`PrivateLapDetail`, my private lap) or C0002
 * (`PublishedLapDetail`, a published lap). The two screens are separate components since FIX-C0001-01.
 * - A lap deleted or hidden meanwhile: tell the user, close, let the list behind refresh (DEL-03).
 */
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import PrivateLapDetail from '@/components/modals/PrivateLapDetail.vue'
import PublishedLapDetail from '@/components/modals/PublishedLapDetail.vue'
import { communityApi, type LapDetail } from '@/api/community'
import { useCurrentModal } from '@/components/modal/modalContext'
import { useDialog } from '@/composables/useDialog'
import { useAppModals } from '@/composables/useAppModals'
import { useModalStore } from '@/stores/modals'
import { ApiError } from '@/utils/api'

const MISSING_MESSAGE = "This lap doesn't exist or has been deleted."

const props = defineProps<{
  lapId: number
  onChange?: (detail: LapDetail) => void
  onMissing?: () => void
}>()

const router = useRouter()
const modal = useCurrentModal()
const modals = useModalStore()
const dialog = useDialog()
const { openLap, openProfile } = useAppModals()

const lap = ref<LapDetail | null>(null)
const failedToLoad = ref<string | null>(null)
let missingHandled = false

async function load() {
  failedToLoad.value = null
  try {
    lap.value = await communityApi.detail(props.lapId)
    // Opened from a link (COM-06) the title is not known beforehand.
    modal.setTitle(lap.value.title)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return missing()
    failedToLoad.value = e instanceof Error ? e.message : 'Could not load this lap.'
  }
}

/** DEL-03: same message as everywhere, then close and let the list behind refresh. */
async function missing() {
  if (missingHandled) return
  missingHandled = true
  modal.close()
  await dialog.alert(MISSING_MESSAGE)
  props.onMissing?.()
}

function changed() {
  if (lap.value) props.onChange?.(lap.value)
}

function goToLap(id: number) {
  void modals.closeAllAndGo(() => router.push(`/app/laps/${id}`))
}

function openSource() {
  const source = lap.value?.source
  if (source?.available && source.lapId !== null) openLap(source.lapId, source.title ?? 'Lap')
}

onMounted(load)
</script>

<template>
  <div class="detail">
    <div v-if="!lap && !failedToLoad" class="loading">
      <SkeletonRows :count="1" :height="28" />
      <SkeletonRows :count="5" :height="52" />
    </div>

    <div v-else-if="failedToLoad" class="error">
      <p>{{ failedToLoad }}</p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </div>

    <PublishedLapDetail
      v-else-if="lap && lap.visibility === 'PUBLISHED'"
      :lap="lap"
      @change="changed"
      @missing="missing"
      @reload="load"
      @go-to-lap="goToLap"
      @open-source="openSource"
      @profile="openProfile"
    />
    <PrivateLapDetail
      v-else-if="lap"
      :lap="lap"
      @go-to-lap="goToLap"
      @open-source="openSource"
      @profile="openProfile"
    />
  </div>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--space-4);
  min-height: 40vh;
}
.loading {
  display: grid;
  gap: var(--space-4);
}
.error {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-4);
  text-align: center;
  color: var(--color-danger);
}
</style>
