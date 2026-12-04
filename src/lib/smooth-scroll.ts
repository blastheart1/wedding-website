/**
 * A slow, eased scroll for guiding a guest down a long page.
 * The browser's own `behavior: 'smooth'` is quick and fixed-speed, which on a phone covers a screen or two in a blink.
 */

/** Slow at the start, quicker in the middle, slow into the landing. 0 to 1 in, 0 to 1 out. */
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

const MIN_MS = 600
const MAX_MS = 1800

/** Milliseconds for a trip of this many pixels: longer trips take longer, never abrupt, never dragging. */
export function scrollDuration(distance: number): number {
  const pixels = Math.abs(distance)
  if (pixels < 4) return 0
  return Math.round(Math.min(MAX_MS, MIN_MS + pixels * 0.6))
}

export interface CenterInput {
  /** The node's top edge relative to the screen, as getBoundingClientRect gives it. */
  nodeTop: number
  nodeHeight: number
  scrollY: number
  viewHeight: number
  /** Height at the bottom that is covered, such as a fixed send bar. */
  reserveBottom: number
  /** The furthest the page can scroll. */
  maxScroll: number
}

/** The scroll position that puts the node in the middle of the visible space, kept within the page. */
export function centeredScrollTop(input: CenterInput): number {
  const centre = input.scrollY + input.nodeTop + input.nodeHeight / 2
  const target = centre - (input.viewHeight - input.reserveBottom) / 2
  return Math.round(Math.min(input.maxScroll, Math.max(0, target)))
}

let stopCurrent: (() => void) | null = null
// Anything the guest does with their own hand or keys ends the animation at once.
const TAKE_OVER = ['touchstart', 'wheel', 'keydown'] as const

/** Scroll the page to `top`. With `reduced` set, or for a tiny move, it jumps straight there. */
export function smoothScrollTo(top: number, reduced: boolean): void {
  stopCurrent?.()
  const root = document.documentElement
  const from = window.scrollY
  const duration = reduced ? 0 : scrollDuration(top - from)
  // The page has CSS smooth scrolling. While we animate, switch it off so each step is an instant, plain scrollTo(x, y)
  // that every browser (Safari and in-app web views included) understands, then put it back.
  const previous = root.style.scrollBehavior
  root.style.scrollBehavior = 'auto'
  const jump = (y: number) => window.scrollTo(0, y)
  if (duration === 0) {
    jump(top)
    root.style.scrollBehavior = previous
    return
  }

  const start = performance.now()
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    for (const event of TAKE_OVER) window.removeEventListener(event, stop)
    root.style.scrollBehavior = previous
    if (stopCurrent === stop) stopCurrent = null
  }
  const step = (now: number) => {
    // The first frame's timestamp can be a hair before `start`; never go backwards.
    const progress = Math.min(1, Math.max(0, (now - start) / duration))
    jump(from + (top - from) * easeInOutCubic(progress))
    if (progress < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  for (const event of TAKE_OVER) window.addEventListener(event, stop, { passive: true, once: true })
  stopCurrent = stop
  frame = requestAnimationFrame(step)
}
