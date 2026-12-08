export type EntourageSide = 'bride' | 'groom' | 'both'

export interface EntourageMember {
  id: number
  name: string
  sortOrder: number
}

export interface EntourageGroup {
  id: number
  title: string
  side: EntourageSide
  attire: string | null
  sortOrder: number
  visible: boolean
  members: EntourageMember[]
}

export type EntourageRow =
  | { kind: 'pair'; left: EntourageGroup | null; right: EntourageGroup | null }
  | { kind: 'wide'; groups: EntourageGroup[] }

/** A shared group with this many names or more takes a whole row; smaller ones flow side by side. */
export const BIG_GROUP = 3

function shown(group: EntourageGroup): EntourageGroup | null {
  if (!group.visible) return null
  const members = [...group.members]
    .map(member => ({ ...member, name: member.name.trim() }))
    .filter(member => member.name)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  return members.length ? { ...group, members } : null
}

/**
 * Turns the groups the couple manages into display rows, in the order they chose.
 * A bride group and the group next to it on the groom side share a row (bride on the left);
 * shared groups are centred, with small ones flowing together and big ones on their own row.
 */
export function layoutEntourage(groups: readonly EntourageGroup[]): EntourageRow[] {
  const ordered = [...groups]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map(shown)
    .filter((group): group is EntourageGroup => group !== null)

  const rows: EntourageRow[] = []
  for (let index = 0; index < ordered.length; index += 1) {
    const group = ordered[index]
    if (group.side === 'both') {
      const last = rows[rows.length - 1]
      const small = group.members.length < BIG_GROUP
      const lastIsSmallRow = last?.kind === 'wide' && last.groups.every(item => item.members.length < BIG_GROUP)
      if (small && lastIsSmallRow) rows[rows.length - 1] = { kind: 'wide', groups: [...last.groups, group] }
      else rows.push({ kind: 'wide', groups: [group] })
      continue
    }
    const next = ordered[index + 1]
    if (next && next.side !== 'both' && next.side !== group.side) {
      rows.push(group.side === 'bride' ? { kind: 'pair', left: group, right: next } : { kind: 'pair', left: next, right: group })
      index += 1
    } else {
      rows.push(group.side === 'bride' ? { kind: 'pair', left: group, right: null } : { kind: 'pair', left: null, right: group })
    }
  }
  return rows
}
