import { asc } from 'drizzle-orm'
import { getDb, schema } from '@/lib/db'
import type { EntourageGroup, EntourageSide } from '@/lib/entourage/layout'

const SIDES: readonly EntourageSide[] = ['bride', 'groom', 'both']

/** Every group with its names, in the order the couple chose. Admin sees hidden groups too. */
export async function loadEntourage(): Promise<EntourageGroup[]> {
  const db = getDb()
  const [groups, members] = await Promise.all([
    db.select().from(schema.entourageGroups).orderBy(asc(schema.entourageGroups.sortOrder), asc(schema.entourageGroups.id)),
    db.select().from(schema.entourageMembers).orderBy(asc(schema.entourageMembers.sortOrder), asc(schema.entourageMembers.id)),
  ])
  return groups.map(group => ({
    id: group.id,
    title: group.title,
    side: SIDES.includes(group.side as EntourageSide) ? (group.side as EntourageSide) : 'both',
    attire: group.attire,
    sortOrder: group.sortOrder,
    visible: group.visible,
    members: members.filter(member => member.groupId === group.id).map(member => ({ id: member.id, name: member.name, sortOrder: member.sortOrder })),
  }))
}

/**
 * What the public page shows. If the tables are not there yet (the migration is applied
 * separately) or the database cannot be reached, the card is simply left out.
 */
export async function getPublicEntourage(): Promise<EntourageGroup[]> {
  try {
    return (await loadEntourage()).filter(group => group.visible)
  } catch (error) {
    console.error('Wedding party unavailable', error instanceof Error ? error.name : 'unknown error')
    return []
  }
}
