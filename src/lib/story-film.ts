import type { StoryFilmSettings } from './presentation'

/** The shortest clip that can be chosen, in seconds. */
export const MIN_CLIP_SECONDS = 0.5

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))
const finite = (value: number, fallback: number): number => (Number.isFinite(value) ? value : fallback)
const round = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places

export interface FilmCropStyle {
  objectPosition: string
  transform: string
  transformOrigin: string
}

/**
 * How the video is framed inside the film. The file itself is never cropped: the frame shows the part
 * around the chosen point, optionally zoomed in around that same point. Shared by the page and the admin preview.
 */
export function filmCropStyle(film: Pick<StoryFilmSettings, 'zoom' | 'focusX' | 'focusY'>): FilmCropStyle {
  const zoom = round(clamp(finite(film.zoom, 1), 1, 3), 2)
  const x = round(clamp(finite(film.focusX, 50), 0, 100), 1)
  const y = round(clamp(finite(film.focusY, 50), 0, 100), 1)
  return { objectPosition: `${x}% ${y}%`, transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` }
}

/** Dragging the picture right shows more of its left side, so the focus point moves the other way. */
export function dragFocus(
  focus: { focusX: number; focusY: number },
  drag: { dx: number; dy: number },
  size: { width: number; height: number },
): { focusX: number; focusY: number } {
  if (size.width <= 0 || size.height <= 0) return { focusX: focus.focusX, focusY: focus.focusY }
  return {
    focusX: round(clamp(focus.focusX - (drag.dx / size.width) * 100, 0, 100), 1),
    focusY: round(clamp(focus.focusY - (drag.dy / size.height) * 100, 0, 100), 1),
  }
}

/**
 * The part of the video that plays: an end of 0 means "to the end". Both ends stay inside the video and at
 * least half a second apart. Until the length is known the saved numbers are used as they are.
 */
export function playRange(
  film: Pick<StoryFilmSettings, 'startSeconds' | 'endSeconds'>,
  duration: number,
): { start: number; end: number } {
  const wanted = Math.max(0, finite(film.startSeconds, 0))
  if (!(duration > 0)) return { start: wanted, end: film.endSeconds > 0 ? film.endSeconds : Infinity }
  const start = round(clamp(wanted, 0, Math.max(0, duration - MIN_CLIP_SECONDS)), 3)
  const end = film.endSeconds > 0 ? round(clamp(film.endSeconds, start + MIN_CLIP_SECONDS, duration), 3) : round(duration, 3)
  return { start, end }
}

/** Where to jump to keep the clip looping inside its range, or null to leave the playhead alone. */
export function nextPlayhead(current: number, start: number, end: number): number | null {
  if (current >= end || current < start - 0.25) return start
  return null
}

/** Minutes, seconds and tenths: 75.06 becomes "1:15.1". */
export function formatTime(seconds: number): string {
  const tenths = Math.round(Math.max(0, finite(seconds, 0)) * 10)
  const minutes = Math.floor(tenths / 600)
  const rest = (tenths % 600) / 10
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`
}
