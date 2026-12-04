'use client'

import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'
import type { InviteView } from '@/lib/invitations/types'
import { Group, Row, PrimaryButton, QuietButton, inputClass, labelClass } from './ui'
import { PlusOneChecklist } from './PlusOneChecklist'
import { MISSING_MESSAGES, firstMissingAnswer, type MissingAnswer } from '@/lib/invitations/rsvp-focus'
import { centeredScrollTop, smoothScrollTo } from '@/lib/smooth-scroll'

interface RsvpFormProps {
  token: string
  view: InviteView
  acknowledgement: string
  onSaved: (view: InviteView) => void
  onCancel?: () => void
}

type Attending = 'yes' | 'no' | ''
/** What is wrong, and where: a missing answer is shown next to its field, anything else above the send bar. */
type Problem = { field: MissingAnswer | 'form'; message: string }

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** How much of the bottom of the screen the fixed send bar covers. */
const SEND_BAR_HEIGHT = 110

/** Glide to a part of the form, centred in the space above the send bar, then move focus to it. */
function bringIntoView(node: HTMLElement | null, focusTarget?: HTMLElement | null) {
  if (!node) return
  const rect = node.getBoundingClientRect()
  smoothScrollTo(centeredScrollTop({
    nodeTop: rect.top, nodeHeight: rect.height, scrollY: window.scrollY, viewHeight: window.innerHeight,
    reserveBottom: SEND_BAR_HEIGHT, maxScroll: document.documentElement.scrollHeight - window.innerHeight,
  }), prefersReducedMotion())
  focusTarget?.focus({ preventScroll: true })
}

/**
 * True once the guest has had the node on screen (and clear of the send bar).
 * Latched: scrolling back up does not take it away. Without IntersectionObserver the answer is simply yes.
 */
function useSeen(ref: RefObject<HTMLElement>, alreadySeen: boolean): boolean {
  const [seen, setSeen] = useState(alreadySeen)
  useEffect(() => {
    if (seen) return
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') return setSeen(true)
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setSeen(true) }, { rootMargin: '0px 0px -120px 0px', threshold: 0.6 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref, seen])
  return seen
}

export function RsvpForm({ token, view, acknowledgement, onSaved, onCancel }: RsvpFormProps) {
  const previous = view.response
  // An invitation whose plus ones are named by the couple is answered by ticking them; any other is answered with a number and names.
  const listed = view.plusOnes ?? []
  const closedList = listed.length > 0
  const [attending, setAttending] = useState<Attending>(previous ? (previous.attending ? 'yes' : 'no') : '')
  const [partySize, setPartySize] = useState(previous?.attending ? Math.max(1, previous.partySize) : 1)
  const [companions, setCompanions] = useState<string[]>(previous?.companions ?? [])
  const [bringing, setBringing] = useState<number[]>(previous?.attending ? previous.bringing ?? [] : [])
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const decisionRef = useRef<HTMLDivElement>(null)
  const acknowledgeRef = useRef<HTMLLabelElement>(null)
  const formProblemRef = useRef<HTMLParagraphElement>(null)
  // A guest who is changing an earlier answer needs no hint; a first-time guest is guided down to the decision first.
  const decisionSeen = useSeen(decisionRef, Boolean(previous))

  const changePartySize = (next: number) => {
    const size = Math.min(view.seats, Math.max(1, next))
    setPartySize(size)
    setCompanions(current => Array.from({ length: size - 1 }, (_unused, index) => current[index] ?? ''))
  }

  const setCompanion = (index: number, value: string) =>
    setCompanions(current => current.map((name, position) => (position === index ? value : name)))

  /** A problem that is not about a missing answer sits above the send bar; make sure the guest sees it. */
  const failed = (message: string) => {
    setProblem({ field: 'form', message })
    requestAnimationFrame(() => bringIntoView(formProblemRef.current))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const missing = firstMissingAnswer({ attending, acknowledged })
    if (missing) {
      // Show it where it is missing: bring that part of the form to the middle of the screen and focus it.
      setProblem({ field: missing, message: MISSING_MESSAGES[missing] })
      if (missing === 'attending') bringIntoView(decisionRef.current, decisionRef.current?.querySelector<HTMLElement>('[role="radio"]'))
      else bringIntoView(acknowledgeRef.current, acknowledgeRef.current?.querySelector<HTMLElement>('input'))
      return
    }
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '')
    setBusy(true)
    setProblem(null)
    try {
      const response = await fetch(`/api/invite/${token}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        referrerPolicy: 'no-referrer',
        body: JSON.stringify({
          attending,
          // A closed list sends only which listed guests are coming; the server supplies their names.
          ...(closedList
            ? { bringing: attending === 'yes' ? bringing : [] }
            : { partySize: attending === 'yes' ? partySize : undefined, companions: attending === 'yes' ? companions.slice(0, partySize - 1) : [] }),
          dietary: text('dietary'),
          songRequest: text('songRequest'),
          message: text('message'),
          acknowledged: true,
        }),
      })
      const json: { success: boolean; data?: InviteView; error?: string } = await response.json()
      if (!json.success || !json.data) return failed(json.error ?? 'Something went wrong. Please try again.')
      onSaved(json.data)
    } catch {
      failed('We could not reach the server. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const attendingRow = (
    <Row>
      <div ref={decisionRef}>
      <p id="attending-label" className={labelClass}>Will you be joining us?</p>
      <div role="radiogroup" aria-labelledby="attending-label" aria-describedby={problem?.field === 'attending' ? 'attending-problem' : undefined}
        className={clsx('grid grid-cols-2 gap-1 rounded-xl bg-[#F5F2EE] p-1', problem?.field === 'attending' && 'ring-2 ring-rosedark/50')}>
        {([['yes', 'Joyfully accept'], ['no', 'Regretfully decline']] as const).map(([value, text]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={attending === value}
            onClick={() => { setAttending(value); setProblem(null) }}
            className={clsx(
              'min-h-[48px] rounded-lg px-3 py-2.5 font-sans text-[15px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink',
              attending === value ? 'bg-white font-medium text-ink shadow-[0_1px_3px_rgba(46,31,26,0.14)]' : 'text-ink2',
            )}
          >
            {text}
          </button>
        ))}
      </div>
      {problem?.field === 'attending' && <p id="attending-problem" role="alert" className="mt-2 font-sans text-[14px] text-rosedark">{problem.message}</p>}
      </div>
    </Row>
  )

  const details = (
    <>
      {attending === 'yes' && (
        <>
          <Row>
            <label className={labelClass} htmlFor="dietary">Dietary needs (optional)</label>
            <input id="dietary" name="dietary" className={inputClass} maxLength={500} defaultValue={previous?.dietary ?? ''} enterKeyHint="next" autoComplete="off" autoCapitalize="sentences" />
          </Row>
          <Row>
            <label className={labelClass} htmlFor="songRequest">A song to get you dancing (optional)</label>
            <input id="songRequest" name="songRequest" className={inputClass} maxLength={255} defaultValue={previous?.songRequest ?? ''} enterKeyHint="next" autoComplete="off" autoCapitalize="words" />
          </Row>
        </>
      )}
      {attending && (
        <Row>
          <label className={labelClass} htmlFor="message">A note for us (optional)</label>
          <textarea id="message" name="message" rows={3} className={clsx(inputClass, 'resize-none')} maxLength={2000} defaultValue={previous?.message ?? ''} autoCapitalize="sentences" />
        </Row>
      )}
    </>
  )

  return (
    <form onSubmit={submit} noValidate>
      {closedList ? (
        <>
          <Group label="Your RSVP">{attendingRow}</Group>
          {attending === 'yes' && <PlusOneChecklist names={listed} bringing={bringing} onChange={setBringing} />}
          {attending && <Group label="A little more">{details}</Group>}
        </>
      ) : (
        <Group label="Your RSVP">
          {attendingRow}

          {attending === 'yes' && view.seats > 1 && (
            <Row>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-sans text-[16px] text-ink">How many are coming?</p>
                  <p className="font-sans text-[13px] text-ink2">Including you, up to {view.seats}</p>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-[#F5F2EE] p-1">
                  <button type="button" aria-label="One fewer guest" disabled={partySize <= 1} onClick={() => changePartySize(partySize - 1)}
                    className="h-11 w-11 rounded-full bg-white font-sans text-[20px] leading-none text-ink disabled:opacity-40">−</button>
                  <output aria-live="polite" className="w-8 text-center font-sans text-[17px] font-medium tabular-nums text-ink">{partySize}</output>
                  <button type="button" aria-label="One more guest" disabled={partySize >= view.seats} onClick={() => changePartySize(partySize + 1)}
                    className="h-11 w-11 rounded-full bg-white font-sans text-[20px] leading-none text-ink disabled:opacity-40">+</button>
                </div>
              </div>
            </Row>
          )}

          {attending === 'yes' && companions.slice(0, partySize - 1).map((name, index) => (
            <Row key={index}>
              <label className={labelClass} htmlFor={`companion-${index}`}>Guest {index + 2} full name</label>
              <input id={`companion-${index}`} className={inputClass} value={name} maxLength={255} autoComplete="off" enterKeyHint="next" autoCapitalize="words"
                onChange={event => setCompanion(index, event.target.value)} required />
            </Row>
          ))}

          {details}
        </Group>
      )}

      <Group>
        <Row className="!p-0">
          <label ref={acknowledgeRef} className={clsx('flex min-h-[56px] cursor-pointer items-start gap-3 px-4 py-3.5', problem?.field === 'acknowledged' && 'bg-rosedark/10')}>
            <input type="checkbox" checked={acknowledged} aria-describedby={problem?.field === 'acknowledged' ? 'acknowledged-problem' : undefined} onChange={event => { setAcknowledged(event.target.checked); setProblem(null) }}
              className="mt-0.5 h-6 w-6 shrink-0 rounded accent-[#2E1F1A]" />
            <span className="font-sans text-[15px] leading-snug text-ink">{acknowledgement}</span>
          </label>
          {problem?.field === 'acknowledged' && <p id="acknowledged-problem" role="alert" className="px-4 pb-3 font-sans text-[14px] text-rosedark">{problem.message}</p>}
        </Row>
      </Group>

      <p ref={formProblemRef} role="alert" aria-live="assertive" className="min-h-[1.5rem] px-4 pt-3 font-sans text-[14px] text-rosedark">{problem?.field === 'form' ? problem.message : ''}</p>

      {/* Room under the last field, as tall as the send bar, so the last field can always scroll up above it. */}
      <div aria-hidden="true" style={{ height: 'calc(7.5rem + env(safe-area-inset-bottom))' }} />

      {/* The send bar stays at the bottom of the screen however long the form is, clear of the home indicator. */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-cream via-cream/95 to-cream/0 pt-6" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto flex w-full max-w-[560px] gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          {onCancel && <QuietButton onClick={onCancel}>Cancel</QuietButton>}
          {decisionSeen
            ? <PrimaryButton type="submit" disabled={busy}>{busy ? 'Sending…' : previous ? 'Save changes' : 'Send RSVP'}</PrimaryButton>
            : (
              // Until the guest has seen the decision there is nothing to send, so the bar points them down to it instead of looking broken.
              <button type="button" aria-label="Scroll down to respond" onClick={() => bringIntoView(decisionRef.current, decisionRef.current?.querySelector<HTMLElement>('[role="radio"]'))}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-ink/25 bg-white px-6 py-3.5 font-sans text-[16px] font-medium text-ink shadow-[0_2px_10px_rgba(46,31,26,0.12)] transition-opacity active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                Respond below
                <ChevronDown size={20} strokeWidth={2.2} aria-hidden="true" className="motion-safe:animate-nudge" />
              </button>
            )}
        </div>
      </div>
    </form>
  )
}
