<script setup lang="ts">
/**
 * T-02: pick a JPG, PNG or WebP (≤ 10 MB), place it in the circle by dragging and zooming (wheel, pinch-free
 * slider), and save a 512×512 JPEG of at most 1 MB. The server checks and re-encodes it again (SEC-08).
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useCurrentModal } from '@/components/modal/modalContext'
import { useDialog } from '@/composables/useDialog'
import { MAX_ZOOM, coverScale, initialCrop, pan, sourceSquare, zoomTo, type CropState } from '@/lib/crop'

const VIEW = 280
const OUTPUT = 512
const MAX_INPUT_BYTES = 10 * 1024 * 1024
const MAX_OUTPUT_BYTES = 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

const props = defineProps<{ onSave: (image: Blob) => Promise<void> }>()

const modal = useCurrentModal()
const dialog = useDialog()
const fileInput = ref<HTMLInputElement | null>(null)
const image = ref<HTMLImageElement | null>(null)
const url = ref<string | null>(null)
const crop = ref<CropState>({ scale: 1, x: 0, y: 0 })
const saving = ref(false)
let drag: { id: number; x: number; y: number } | null = null

const size = computed(() => (image.value ? { width: image.value.naturalWidth, height: image.value.naturalHeight } : null))
const minScale = computed(() => (size.value ? coverScale(size.value, VIEW) : 1))
const zoom = computed({
  get: () => crop.value.scale / minScale.value,
  set: (z: number) => {
    if (size.value) crop.value = zoomTo(crop.value, z * minScale.value, size.value, VIEW)
  },
})
const imageStyle = computed(() =>
  size.value
    ? {
        width: `${size.value.width * crop.value.scale}px`,
        height: `${size.value.height * crop.value.scale}px`,
        transform: `translate(${crop.value.x}px, ${crop.value.y}px)`,
      }
    : {},
)

function choose() {
  fileInput.value?.click()
}

function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!TYPES.includes(file.type)) {
    dialog.toast('Choose a JPG, PNG or WebP image.', { variant: 'error' })
    return
  }
  if (file.size > MAX_INPUT_BYTES) {
    dialog.toast('Choose an image of 10 MB or less.', { variant: 'error' })
    return
  }
  const next = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    release()
    url.value = next
    image.value = img
    crop.value = initialCrop({ width: img.naturalWidth, height: img.naturalHeight }, VIEW)
  }
  img.onerror = () => {
    URL.revokeObjectURL(next)
    dialog.toast("This image can't be read.", { variant: 'error' })
  }
  img.src = next
}

function onPointerDown(event: PointerEvent) {
  if (!size.value || drag) return
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId || !size.value) return
  crop.value = pan(crop.value, event.clientX - drag.x, event.clientY - drag.y, size.value, VIEW)
  drag = { ...drag, x: event.clientX, y: event.clientY }
}

function onPointerUp(event: PointerEvent) {
  if (drag?.id === event.pointerId) drag = null
}

function onWheel(event: WheelEvent) {
  if (!size.value) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const factor = Math.exp(-event.deltaY * 0.0015)
  crop.value = zoomTo(crop.value, crop.value.scale * factor, size.value, VIEW, event.clientX - rect.left, event.clientY - rect.top)
}

function onKey(event: KeyboardEvent) {
  if (!size.value) return
  const step = event.shiftKey ? 20 : 5
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [step, 0],
    ArrowRight: [-step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
  }
  const move = moves[event.key]
  if (!move) return
  event.preventDefault()
  crop.value = pan(crop.value, move[0], move[1], size.value, VIEW)
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
}

async function render(): Promise<Blob> {
  const img = image.value as HTMLImageElement
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT
  canvas.height = OUTPUT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare the image.')
  ctx.fillStyle = '#fff' // transparent PNG areas become white in a JPEG
  ctx.fillRect(0, 0, OUTPUT, OUTPUT)
  ctx.imageSmoothingQuality = 'high'
  const { sx, sy, size: side } = sourceSquare(crop.value, VIEW)
  ctx.drawImage(img, sx, sy, side, side, 0, 0, OUTPUT, OUTPUT)
  for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5]) {
    const blob = await toBlob(canvas, quality)
    if (blob && blob.size <= MAX_OUTPUT_BYTES) return blob
  }
  throw new Error('The image is too large. Try another one.')
}

async function save() {
  if (!image.value || saving.value) return
  saving.value = true
  try {
    await props.onSave(await render())
    modal.close(true)
  } catch (e) {
    dialog.toast(e instanceof Error ? e.message : 'Could not save the image.', { variant: 'error' })
  } finally {
    saving.value = false
  }
}

function release() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = null
}

onBeforeUnmount(release)
</script>

<template>
  <div class="cropper">
    <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onFile" />
    <div
      class="stage"
      :class="{ empty: !image }"
      :style="{ width: `${VIEW}px`, height: `${VIEW}px` }"
      tabindex="0"
      role="img"
      :aria-label="image ? 'Image position: drag, scroll or use the arrow keys' : 'No image chosen'"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel.prevent="onWheel"
      @keydown="onKey"
    >
      <img v-if="url" :src="url" alt="" class="picture" :style="imageStyle" draggable="false" />
      <button v-else type="button" class="btn btn-secondary" @click="choose">Choose an image</button>
      <div class="mask" aria-hidden="true" />
    </div>

    <label v-if="image" class="zoom">
      <span class="sr-only">Zoom</span>
      <span aria-hidden="true">−</span>
      <input v-model.number="zoom" type="range" min="1" :max="MAX_ZOOM" step="0.01" />
      <span aria-hidden="true">+</span>
    </label>
    <p class="hint">JPG, PNG or WebP, up to 10 MB.</p>

    <footer class="actions">
      <button v-if="image" type="button" class="btn btn-ghost" @click="choose">Choose another</button>
      <span class="spacer" />
      <button type="button" class="btn btn-secondary" @click="modal.close(false)">Cancel</button>
      <button type="button" class="btn btn-primary" :disabled="!image || saving" @click="save">
        {{ saving ? 'Saving…' : 'Save' }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.cropper {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
}
.stage {
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-gray-900, #111);
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.stage.empty {
  display: grid;
  place-items: center;
  background: var(--color-surface-sunken);
  cursor: default;
}
.stage:active {
  cursor: grabbing;
}
.stage:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.picture {
  position: absolute;
  top: 0;
  left: 0;
  max-width: none;
  transform-origin: 0 0;
  pointer-events: none;
}
.mask {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 999px rgb(0 0 0 / 0.5);
  pointer-events: none;
}
.stage.empty .mask {
  box-shadow: none;
  border: 2px dashed var(--color-border);
}
.zoom {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  max-width: 280px;
  color: var(--color-text-muted);
}
.zoom input {
  flex: 1;
}
.hint {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.actions {
  display: flex;
  gap: var(--space-2);
  width: 100%;
}
.spacer {
  flex: 1;
}
</style>
