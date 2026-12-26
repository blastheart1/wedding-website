'use client'

import { useId } from 'react'
import { GIFT_ART, MAX_FUNDS, MAX_IDEAS, MAX_WISHES, parseSitePresentation, type GiftArt, type GiftsSettings } from '@/lib/presentation'
import { useAdminConfig, useUnsavedWarning } from '@/app/admin/_lib/useAdminConfig'
import { PageHeader } from '@/app/admin/_ui/PageHeader'
import { Button, ConfirmButton, Group, Row, inputClass, labelClass } from '@/app/admin/_ui/primitives'
import { LoadState, TextRow, ToggleRow } from '@/app/admin/_ui/forms'

const replaceAt = <T,>(items: T[], index: number, patch: Partial<T>): T[] =>
  items.map((item, position) => (position === index ? { ...item, ...patch } : item))
const removeAt = <T,>(items: T[], index: number): T[] => items.filter((_item, position) => position !== index)

const artLabel = (art: GiftArt) => (art === 'none' ? 'No drawing' : art.charAt(0).toUpperCase() + art.slice(1).replace('-', ' '))

function DrawingRow({ value, onChange }: { value: GiftArt; onChange: (art: GiftArt) => void }) {
  const id = useId()
  return (
    <Row>
      <label className={labelClass} htmlFor={id}>Drawing</label>
      <select id={id} className={inputClass} value={value} onChange={event => onChange(event.target.value as GiftArt)}>
        {GIFT_ART.map(art => <option key={art} value={art}>{artLabel(art)}</option>)}
      </select>
    </Row>
  )
}

export function GiftsView() {
  const { config, setConfig, loading, error, dirty, saving, save } = useAdminConfig()
  useUnsavedWarning(dirty)
  const gifts = parseSitePresentation(config.sitePresentation).gifts

  const update = (patch: Partial<GiftsSettings>) =>
    setConfig(current => {
      const previous = parseSitePresentation(current.sitePresentation)
      return { ...current, sitePresentation: JSON.stringify({ ...previous, gifts: { ...previous.gifts, ...patch } }) }
    })

  return (
    <>
      <PageHeader title="Gift ideas" subtitle={dirty ? 'You have unsaved changes.' : undefined}>
        <Button tone="primary" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
      </PageHeader>
      <LoadState loading={loading} error={error} />

      {!loading && !error && (
        <>
          <Group footnote="Shown after the RSVP scene and before the FAQ. Anything left empty is not shown.">
            <ToggleRow label="Show gift ideas on the site" checked={gifts.enabled} onChange={enabled => update({ enabled })} />
          </Group>

          <Group label="Heading">
            <TextRow label="Small line above" value={gifts.eyebrow} maxLength={60} onChange={eyebrow => update({ eyebrow })} />
            <TextRow label="Heading" value={gifts.heading} maxLength={80} onChange={heading => update({ heading })} />
            <TextRow label="Heading, italic part" value={gifts.italic} maxLength={80} onChange={italic => update({ italic })} />
            <TextRow label="Introduction" rows={3} value={gifts.intro} maxLength={600} onChange={intro => update({ intro })} />
          </Group>

          {gifts.wishes.map((wish, index) => (
            <Group key={index} label={`Gift list ${index + 1}`}>
              <TextRow label="Title" value={wish.title} maxLength={80} onChange={title => update({ wishes: replaceAt(gifts.wishes, index, { title }) })} />
              {wish.ideas.map((idea, position) => {
                const setIdea = (patch: Partial<typeof idea>) => update({ wishes: replaceAt(gifts.wishes, index, { ideas: replaceAt(wish.ideas, position, patch) }) })
                return (
                  <div key={position} className="border-t border-black/[0.07]">
                    <TextRow label={`Idea ${position + 1}`} rows={2} value={idea.text} maxLength={300} onChange={text => setIdea({ text })} />
                    <DrawingRow value={idea.art} onChange={art => setIdea({ art })} />
                  </div>
                )
              })}
              {wish.ideas.length < MAX_IDEAS && (
                <Row><Button onClick={() => update({ wishes: replaceAt(gifts.wishes, index, { ideas: [...wish.ideas, { text: '', art: 'none' }] }) })}>Add idea</Button></Row>
              )}
              <Row><ConfirmButton confirmText="Tap again to remove" onConfirm={() => update({ wishes: removeAt(gifts.wishes, index) })}>Remove list</ConfirmButton></Row>
            </Group>
          ))}
          {gifts.wishes.length < MAX_WISHES && (
            <div className="mt-4"><Button onClick={() => update({ wishes: [...gifts.wishes, { title: '', ideas: [{ text: '', art: 'none' }] }] })}>Add gift list</Button></div>
          )}

          <Group label="Funds">
            <TextRow label="Heading" value={gifts.fundsHeading} maxLength={120} onChange={fundsHeading => update({ fundsHeading })} />
          </Group>
          {gifts.funds.map((fund, index) => (
            <Group key={index} label={`Fund ${index + 1}`}>
              <TextRow label="Name" value={fund.title} maxLength={80} onChange={title => update({ funds: replaceAt(gifts.funds, index, { title }) })} />
              <TextRow label="Description" rows={2} value={fund.text} maxLength={400} onChange={text => update({ funds: replaceAt(gifts.funds, index, { text }) })} />
              <DrawingRow value={fund.art} onChange={art => update({ funds: replaceAt(gifts.funds, index, { art }) })} />
              <Row><ConfirmButton confirmText="Tap again to remove" onConfirm={() => update({ funds: removeAt(gifts.funds, index) })}>Remove fund</ConfirmButton></Row>
            </Group>
          ))}
          {gifts.funds.length < MAX_FUNDS && (
            <div className="mt-4"><Button onClick={() => update({ funds: [...gifts.funds, { title: '', text: '', art: 'none' }] })}>Add fund</Button></div>
          )}

          <Group label="Closing">
            <TextRow label="Thank-you message" rows={3} value={gifts.closing} maxLength={600} onChange={closing => update({ closing })} />
          </Group>
        </>
      )}
    </>
  )
}
