'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { EntourageGroup, EntourageSide } from '@/lib/entourage/layout'
import { parseNames } from '@/lib/entourage/schemas'
import { adminFetch, errorMessage } from '@/app/admin/_lib/api'
import { IconButton, PageHeader } from '@/app/admin/_ui/PageHeader'
import { Button, ConfirmButton, Group, Row, Sheet, inputClass, labelClass } from '@/app/admin/_ui/primitives'
import { LoadState, ToggleRow } from '@/app/admin/_ui/forms'

const API = '/api/admin/entourage'
const SIDES: { value: EntourageSide; label: string }[] = [
  { value: 'bride', label: 'Bride side (left column)' },
  { value: 'groom', label: 'Groom side (right column)' },
  { value: 'both', label: 'Both, centred' },
]
const SIDE_NAME: Record<EntourageSide, string> = { bride: 'Bride', groom: 'Groom', both: 'Both' }
type Editing = { kind: 'new' } | { kind: 'edit'; group: EntourageGroup } | null

export function EntourageView() {
  const [groups, setGroups] = useState<EntourageGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Editing>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setGroups((await adminFetch<{ data?: EntourageGroup[] }>(API)).data ?? [])
      setError('')
    } catch (problem) {
      setError(errorMessage(problem))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  /** Runs one change, then reloads so the list always shows what the server has. */
  const run = async (work: () => Promise<unknown>, done: string) => {
    if (busy) return false
    setBusy(true)
    try {
      await work()
      toast.success(done)
      await load()
      return true
    } catch (problem) {
      toast.error(errorMessage(problem))
      return false
    } finally {
      setBusy(false)
    }
  }

  const move = (index: number, by: -1 | 1) => {
    const target = index + by
    if (target < 0 || target >= groups.length) return
    const next = groups.map(group => group.id)
    ;[next[index], next[target]] = [next[target], next[index]]
    run(() => adminFetch(API, { method: 'PUT', body: { order: next } }), 'Order saved')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const form = new FormData(event.currentTarget)
    const body = {
      title: String(form.get('title') ?? '').trim(),
      side: String(form.get('side') ?? 'both'),
      attire: String(form.get('attire') ?? '').trim(),
      names: parseNames(String(form.get('names') ?? '')),
    }
    if (!body.title) return void toast.error('Please give the group a title.')
    const saved = editing.kind === 'new'
      ? await run(() => adminFetch(API, { method: 'POST', body }), 'Group added')
      : await run(() => adminFetch(API, { method: 'PATCH', body: { id: editing.group.id, ...body } }), 'Saved')
    if (saved) setEditing(null)
  }

  const current = editing?.kind === 'edit' ? editing.group : null
  const shown = groups.filter(group => group.visible && group.members.length > 0).length

  return (
    <>
      <PageHeader title="Wedding party" subtitle={loading ? undefined : `${shown} of ${groups.length} groups shown on the site`}>
        <IconButton icon={Plus} label="Add a group" tone="primary" onClick={() => setEditing({ kind: 'new' })} />
      </PageHeader>
      <LoadState loading={loading} error={error} />

      {!loading && !error && (
        <Group footnote="A bride group and the groom group next to it share a row. Groups with no names are not shown. Use the arrows to change the order.">
          {groups.length === 0 && <Row><p className="py-6 text-center text-[15px] text-black/45">No groups yet. Use the plus button to add the first one.</p></Row>}
          {groups.map((group, index) => (
            <div key={group.id} className="flex items-stretch border-t border-black/[0.07] first:border-t-0">
              <div className="flex flex-col justify-center gap-0.5 pl-2">
                <button type="button" aria-label="Move up" disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded p-1 text-black/45 disabled:opacity-25"><ArrowUp size={16} strokeWidth={2.2} aria-hidden="true" /></button>
                <button type="button" aria-label="Move down" disabled={busy || index === groups.length - 1} onClick={() => move(index, 1)} className="rounded p-1 text-black/45 disabled:opacity-25"><ArrowDown size={16} strokeWidth={2.2} aria-hidden="true" /></button>
              </div>
              <button type="button" onClick={() => setEditing({ kind: 'edit', group })}
                className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left active:bg-black/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black/50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] text-black/90">{group.title}</span>
                  <span className="block truncate text-[13px] text-black/45">{SIDE_NAME[group.side]} · {group.members.length === 1 ? '1 name' : `${group.members.length} names`}{group.attire ? ` · ${group.attire}` : ''}</span>
                </span>
                {!group.visible && <span className="shrink-0 text-[15px] text-black/50">Hidden</span>}
                <ChevronRight size={18} strokeWidth={2.2} className="shrink-0 text-black/25" aria-hidden="true" />
              </button>
            </div>
          ))}
        </Group>
      )}

      {editing && (
        <Sheet title={editing.kind === 'new' ? 'New group' : 'Edit group'} onClose={() => setEditing(null)}>
          <form onSubmit={submit}>
            <Group>
              <Row><label className={labelClass} htmlFor="party-title">Title</label><input id="party-title" name="title" className={inputClass} maxLength={80} defaultValue={current?.title ?? ''} placeholder="Bridesmaids" required autoFocus /></Row>
              <Row><label className={labelClass} htmlFor="party-side">Where it is shown</label>
                <select id="party-side" name="side" className={inputClass} defaultValue={current?.side ?? 'both'}>{SIDES.map(side => <option key={side.value} value={side.value}>{side.label}</option>)}</select></Row>
              <Row><label className={labelClass} htmlFor="party-attire">Attire (optional)</label><input id="party-attire" name="attire" className={inputClass} maxLength={120} defaultValue={current?.attire ?? ''} placeholder="Shades of pink" /></Row>
              <Row><label className={labelClass} htmlFor="party-names">Names, one per line</label><textarea id="party-names" name="names" rows={7} className={`${inputClass} resize-y`} defaultValue={current?.members.map(member => member.name).join('\n') ?? ''} /></Row>
              {current && (
                <ToggleRow label="Show on the site" checked={current.visible}
                  onChange={visible => { setEditing({ kind: 'edit', group: { ...current, visible } }); run(() => adminFetch(API, { method: 'PATCH', body: { id: current.id, visible } }), visible ? 'Group shown' : 'Group hidden') }} />
              )}
            </Group>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" tone="primary" disabled={busy}>{editing.kind === 'new' ? 'Add group' : 'Save'}</Button>
              {current && <ConfirmButton confirmText="Tap again to delete" disabled={busy}
                onConfirm={async () => { if (await run(() => adminFetch(`${API}?id=${current.id}`, { method: 'DELETE' }), 'Group deleted')) setEditing(null) }}>Delete</ConfirmButton>}
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}
