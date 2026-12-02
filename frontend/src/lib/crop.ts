/**
 * T-02: the math of the profile image cropper, kept pure for tests. The image is drawn at `scale` with its
 * top-left corner at (`x`, `y`) inside a square viewport of `view` pixels; the round crop is the viewport.
 * The image always covers the viewport, so the crop never shows empty space.
 */
export interface CropState {
  scale: number
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** How far the slider and the wheel can zoom in, relative to the smallest scale that covers the circle. */
export const MAX_ZOOM = 4

/** The smallest scale at which the image covers the viewport. */
export function coverScale(image: Size, view: number): number {
  return view / Math.min(image.width, image.height)
}

/** Keeps the image covering the viewport. */
export function clamp(state: CropState, image: Size, view: number): CropState {
  const min = coverScale(image, view)
  const scale = Math.min(Math.max(state.scale, min), min * MAX_ZOOM)
  const width = image.width * scale
  const height = image.height * scale
  return {
    scale,
    x: Math.min(0, Math.max(view - width, state.x)),
    y: Math.min(0, Math.max(view - height, state.y)),
  }
}

/** The starting position: just covering, centered. */
export function initialCrop(image: Size, view: number): CropState {
  const scale = coverScale(image, view)
  return clamp({ scale, x: (view - image.width * scale) / 2, y: (view - image.height * scale) / 2 }, image, view)
}

/** Moves the image by a drag of (`dx`, `dy`) viewport pixels. */
export function pan(state: CropState, dx: number, dy: number, image: Size, view: number): CropState {
  return clamp({ ...state, x: state.x + dx, y: state.y + dy }, image, view)
}

/** Zooms to `scale`, keeping the image point under (`ax`, `ay`) (viewport pixels) where it is. */
export function zoomTo(state: CropState, scale: number, image: Size, view: number, ax = view / 2, ay = view / 2): CropState {
  const ratio = scale / state.scale
  return clamp({ scale, x: ax - (ax - state.x) * ratio, y: ay - (ay - state.y) * ratio }, image, view)
}

/** The square of the source image that the viewport shows, in image pixels (for `drawImage`). */
export function sourceSquare(state: CropState, view: number): { sx: number; sy: number; size: number } {
  return { sx: -state.x / state.scale, sy: -state.y / state.scale, size: view / state.scale }
}
