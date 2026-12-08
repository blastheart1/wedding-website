'use client'

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import clsx from 'clsx'
import { useWorldMotion } from '@/lib/site-motion'
import { backgroundVideoUrl, filmPosterUrl } from '@/lib/media'
import { dragFocus, filmCropStyle, nextPlayhead, playRange } from '@/lib/story-film'
import type { StoryFilmSettings } from '@/lib/presentation'

interface StoryFilmProps {
  film: StoryFilmSettings
  /** Admin preview only: the picture can be dragged to choose the framing. */
  onFocusChange?: (focus: { focusX: number; focusY: number }) => void
  /** Admin preview only: told how long the video is, so the start and end sliders can be sized. */
  onDuration?: (seconds: number) => void
}

/**
 * One instax-style film with a muted, autoplaying video. It plays only the chosen part, looping, and only
 * while it is on screen; with reduced motion or Save-Data it shows the still picture instead. The video file is
 * never cropped: the framing is done by the browser around the chosen point.
 */
export function StoryFilm({ film, onFocusChange, onDuration }: StoryFilmProps) {
  const { reduced } = useWorldMotion()
  const frame = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [visible, setVisible] = useState(false)
  const [duration, setDuration] = useState(0)
  // Chosen on the device, so a phone fetches the small copy and nothing is downloaded with Save-Data on.
  const [src, setSrc] = useState<string>()
  const range = playRange(film, duration)

  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    setSrc(saveData || !film.url ? undefined : backgroundVideoUrl(film.url, window.matchMedia('(max-width: 767px)').matches))
    setDuration(0)
  }, [film.url])

  useEffect(() => {
    const node = frame.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '200px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = video.current
    if (!element || !src) return
    element.muted = true
    if (reduced || !visible) {
      element.pause()
      return
    }
    if (element.currentTime < range.start || element.currentTime >= range.end) element.currentTime = range.start
    element.play().catch(() => { /* Autoplay can be refused; the poster stays. */ })
    let raf = 0
    let lastTry = 0
    const tick = (now: number) => {
      const next = nextPlayhead(element.currentTime, range.start, range.end)
      if (next !== null) element.currentTime = next
      // If playback was interrupted while the film is on screen (the browser can do this), ask again.
      if (element.paused && now - lastTry > 500) {
        lastTry = now
        element.play().catch(() => undefined)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced, visible, src, range.start, range.end])

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!last.current || !onFocusChange) return
    const rect = event.currentTarget.getBoundingClientRect()
    onFocusChange(dragFocus(film, { dx: event.clientX - last.current.x, dy: event.clientY - last.current.y }, { width: rect.width, height: rect.height }))
    last.current = { x: event.clientX, y: event.clientY }
  }

  return (
    <figure className="story-film mx-auto w-full max-w-[340px] rounded-[3px] bg-white px-[14px] pt-[14px] shadow-[0_8px_30px_rgba(46,31,26,0.16)] sm:max-w-[400px]">
      <div
        ref={frame}
        className={clsx('relative aspect-[46/62] w-full overflow-hidden bg-ink/10', onFocusChange && 'cursor-grab touch-none active:cursor-grabbing')}
        onPointerDown={onFocusChange ? event => { event.currentTarget.setPointerCapture(event.pointerId); last.current = { x: event.clientX, y: event.clientY } } : undefined}
        onPointerMove={onMove}
        onPointerUp={() => { last.current = null }}
        onPointerCancel={() => { last.current = null }}
      >
        <video
          ref={video}
          aria-hidden="true"
          muted
          playsInline
          preload="metadata"
          poster={filmPosterUrl(film.url, range.start)}
          src={src}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
          style={filmCropStyle(film)}
          onLoadedMetadata={event => { setDuration(event.currentTarget.duration); onDuration?.(event.currentTarget.duration) }}
          onEnded={event => { event.currentTarget.currentTime = range.start; event.currentTarget.play().catch(() => undefined) }}
        />
      </div>
      <figcaption className="flex min-h-[76px] items-center justify-center px-2 pb-3 pt-4 text-center font-display text-[21px] italic leading-snug text-ink2">
        {film.caption}
      </figcaption>
    </figure>
  )
}
