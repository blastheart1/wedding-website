import type { NextRequest } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '@/lib/db'
import { isAdminRequest } from '@/lib/auth'
import { fail, failFrom, ok, parseId, unauthorized } from '@/lib/invitations/admin-http'
import { loadEntourage } from '@/lib/entourage'
import { groupInputSchema, groupUpdateSchema, reorderSchema } from '@/lib/entourage/schemas'

export const dynamic = 'force-dynamic'

type Db = ReturnType<typeof getDb>

/** Replaces a group's names in one transaction so a half-saved list can never be left behind. */
async function replaceNames(db: Db, groupId: number, names: string[]) {
  const clear = db.delete(schema.entourageMembers).where(eq(schema.entourageMembers.groupId, groupId))
  if (!names.length) return void (await clear)
  await db.batch([clear, db.insert(schema.entourageMembers).values(names.map((name, index) => ({ groupId, name, sortOrder: index })))])
}

export async function GET(request: NextRequest) {
  if (!await isAdminRequest(request)) return unauthorized()
  try {
    return ok(await loadEntourage())
  } catch (error) {
    return failFrom(error, 'wedding party list')
  }
}

export async function POST(request: NextRequest) {
  if (!await isAdminRequest(request)) return unauthorized()
  try {
    const { names, ...group } = groupInputSchema.parse(await request.json())
    const db = getDb()
    const existing = await db.select({ sortOrder: schema.entourageGroups.sortOrder }).from(schema.entourageGroups)
    const next = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1
    const [created] = await db.insert(schema.entourageGroups).values({ ...group, sortOrder: next }).returning()
    await replaceNames(db, created.id, names)
    return ok({ id: created.id }, 201)
  } catch (error) {
    return failFrom(error, 'wedding party create')
  }
}

export async function PATCH(request: NextRequest) {
  if (!await isAdminRequest(request)) return unauthorized()
  try {
    const { id, names, ...changes } = groupUpdateSchema.parse(await request.json())
    const db = getDb()
    const fields = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined))
    if (Object.keys(fields).length) {
      const updated = await db.update(schema.entourageGroups).set(fields).where(eq(schema.entourageGroups.id, id)).returning({ id: schema.entourageGroups.id })
      if (!updated.length) return fail('That group no longer exists.', 404)
    } else {
      const found = await db.select({ id: schema.entourageGroups.id }).from(schema.entourageGroups).where(eq(schema.entourageGroups.id, id))
      if (!found.length) return fail('That group no longer exists.', 404)
    }
    if (names) await replaceNames(db, id, names)
    return ok({ id })
  } catch (error) {
    return failFrom(error, 'wedding party update')
  }
}

/** Reorder: the body lists every group id in the order to show them. */
export async function PUT(request: NextRequest) {
  if (!await isAdminRequest(request)) return unauthorized()
  try {
    const { order } = reorderSchema.parse(await request.json())
    const db = getDb()
    await Promise.all(order.map((id, index) => db.update(schema.entourageGroups).set({ sortOrder: index }).where(eq(schema.entourageGroups.id, id))))
    return ok({ count: order.length })
  } catch (error) {
    return failFrom(error, 'wedding party reorder')
  }
}

export async function DELETE(request: NextRequest) {
  if (!await isAdminRequest(request)) return unauthorized()
  const id = parseId(new URL(request.url).searchParams.get('id') ?? '')
  if (id === null) return fail('Invalid id.', 400)
  try {
    await getDb().delete(schema.entourageGroups).where(eq(schema.entourageGroups.id, id))
    return ok({ id })
  } catch (error) {
    return failFrom(error, 'wedding party delete')
  }
}
