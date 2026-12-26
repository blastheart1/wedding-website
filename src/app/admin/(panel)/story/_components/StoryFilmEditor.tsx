'use client'

import { useId, useState } from 'react'
import { toast } from 'sonner'
import { StoryFilm } from '@/components/sections/StoryFilm'
import { parseSitePresentation, type StoryFilmSettings } from '@/lib/presentation'
import { MIN_CLIP_SECONDS, formatTime, playRange } from '@/lib/story-film'
import { errorMessage, uploadVideo } from '@/app/admin/_lib/api'
import type { AdminConfig } from '@/app/admin/_lib/useAdminConfig'
import { ConfirmButton, Group, Row, labelClass } from '@/app/admin/_ui/primitives'
import { TextRow, ToggleRow } from '@/app/admin/_ui/forms'

interface RangeRowProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  disabled?: boolean
  onChange: (value: number) => void
}

function RangeRow({ label, value, min, max, step, display, disabled, onChange }: RangeRowProps) {
  const id = useId()
  return (
    <Row>
      <label htmlFor={id} className={`${labelClass} flex justify-between`}>
        <span>{label}</span>
        <span className="tabular-nums text-black/70">{display}</span>
      </label>
      <input
        id={id} type="range" className="h-8 w-full accent-black/70 disabled:opacity-40"
        value={value} min={min} max={Math.max(min, max)} step={step} disabled={disabled}
        onChange={event => onChange(Number(event.target.value))}
      />
    </Row>
  )
}

interface StoryFilmEditorProps {
  config: AdminConfig
  setConfig: (update: (current: AdminConfig) => AdminConfig) => void
}

/** The film in the story section: choose the video, frame it, and pick the part that plays. */
export function StoryFilmEditor({ config, setConfig }: StoryFilmEditorProps) {
  const film = parseSitePresentation(config.sitePresentation).storyFilm
  const [duration, setDuration] = useState(0)
  const [uploading, setUploading] = useState(false)
  const range = playRange(film, duration)
  const known = duration > 0

  const update = (patch: Partial<StoryFilmSettings>) =>
    setConfig(current => {
      const previous = parseSitePresentation(current.sitePresentation)
      return { ...current, sitePresentation: JSON.stringify({ ...previous, storyFilm: { ...previous.storyFilm, ...patch } }) }
    })

  const setStart = (start: number) => {
    const end = film.endSeconds > 0 && film.endSeconds < start + MIN_CLIP_SECONDS ? Math.min(duration, start + MIN_CLIP_SECONDS) : film.endSeconds
    update({ startSeconds: start, endSeconds: end >= duration - 0.05 ? 0 : end })
  }
  // An end at the very end of the video is saved as 0, meaning "to the end", so a longer replacement still plays fully.
  const setEnd = (end: number) => update({ endSeconds: end >= duration - 0.05 ? 0 : end })

  const upload = async (file: File) => {
    setUploading(true)
    try {
      const video = await uploadVideo(file, 'wedding/story')
      update({ url: video.url, enabled: true, startSeconds: 0, endSeconds: 0, zoom: 1, focusX: 50, focusY: 50 })
      toast.success('Video uploaded. Press Save to publish it.')
    } catch (problem) {
      toast.error(errorMessage(problem))
    } finally {
      setUploading(false)
    }
  }

  return (
    <Group
      label="Film video"
      footnote="One instax film with a muted, looping video can replace the six photos. Drag the picture to frame it. Nothing changes on the site until you press Save."
    >
      <Row>
        {film.url
          ? <StoryFilm film={film} onFocusChange={focus => update(focus)} onDuration={setDuration} />
          : <p className="py-8 text-center text-[15px] text-black/45">No video yet. Upload one below.</p>}
      </Row>
      <ToggleRow label="Show the film instead of the six photos" hint="Off shows the photo grid again." checked={film.enabled} onChange={enabled => update({ enabled })} />
      <RangeRow label="Zoom" value={film.zoom} min={1} max={3} step={0.05} display={`${film.zoom.toFixed(2)}x`} disabled={!film.url} onChange={zoom => update({ zoom })} />
      <RangeRow label="Left / right" value={film.focusX} min={0} max={100} step={0.5} display={`${Math.round(film.focusX)}%`} disabled={!film.url} onChange={focusX => update({ focusX })} />
      <RangeRow label="Up / down" value={film.focusY} min={0} max={100} step={0.5} display={`${Math.round(film.focusY)}%`} disabled={!film.url} onChange={focusY => update({ focusY })} />
      <RangeRow label="Start" value={range.start} min={0} max={Math.max(0, duration - MIN_CLIP_SECONDS)} step={0.1} display={formatTime(range.start)} disabled={!known} onChange={setStart} />
      <RangeRow label="End" value={Number.isFinite(range.end) ? range.end : 0} min={Math.min(duration, range.start + MIN_CLIP_SECONDS)} max={duration} step={0.1} display={known ? formatTime(range.end) : '-'} disabled={!known} onChange={setEnd} />
      <TextRow label="Caption (optional)" value={film.caption} maxLength={120} onChange={caption => update({ caption })} />
      <TextRow label="Video address (https)" value={film.url} type="url" hint="Filled in by Upload. You can also paste a Cloudinary video address." onChange={url => update({ url })} />
      <Row className="flex flex-wrap items-center gap-2">
        <label className="cursor-pointer rounded-full bg-black/[0.055] px-4 py-2.5 text-[15px] font-medium text-black/85">
          {uploading ? 'Uploading…' : film.url ? 'Replace video' : 'Upload video'}
          <input type="file" accept="video/*" className="sr-only" disabled={uploading}
            onChange={event => { const file = event.target.files?.[0]; if (file) upload(file); event.target.value = '' }} />
        </label>
        {film.url && <ConfirmButton confirmText="Tap again to remove" onConfirm={() => update({ url: '', enabled: false, startSeconds: 0, endSeconds: 0 })}>Remove video</ConfirmButton>}
      </Row>
    </Group>
  )
}
