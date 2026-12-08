// Guarded, additive loader for the wedding party. Run with: npm run db:seed-entourage -- --file=<path to JSON>
// The JSON (groups with titles, sides, attire and names) is kept OUTSIDE this public repository.
// Default is an offline plan: nothing is read from the database and nothing is written.
// Applying requires --apply and --target-host=<exact database hostname>. It refuses to run if
// either table already has rows, loads everything in one transaction, and prints the rollback.
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { neon } from '@neondatabase/serverless'
import { seedFileSchema } from '../src/lib/entourage/schemas'

const root = path.resolve(__dirname, '..')
const SAFE = /^(Use no flags|Applying requires|Choose the|Invalid wedding|DATABASE_URL is missing|The expected target|Tables are not empty|The wedding party tables)/

async function main() {
  const args = process.argv.slice(2)
  const valueOf = (prefix: string) => args.find(arg => arg.startsWith(prefix))?.slice(prefix.length)
  const apply = args.includes('--apply')
  const targetHost = valueOf('--target-host=')
  const file = valueOf('--file=')
  if (args.some(arg => arg !== '--apply' && !arg.startsWith('--target-host=') && !arg.startsWith('--file='))) {
    throw new Error('Use --file=<json> for the offline plan, or add --apply --target-host=<exact database hostname>.')
  }
  if (!file) throw new Error('Choose the JSON file to load with --file=<path>.')
  if (apply && !targetHost) throw new Error('Applying requires --apply --target-host=<exact database hostname>. Nothing was written.')

  const parsed = seedFileSchema.safeParse(JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')))
  if (!parsed.success) throw new Error('Invalid wedding party file: ' + parsed.error.errors[0].message)
  const { groups } = parsed.data
  const summary = groups.map(group => ({ title: group.title, side: group.side, visible: group.visible, names: group.names.length }))
  const total = groups.reduce((sum, group) => sum + group.names.length, 0)

  if (!apply) {
    console.log(JSON.stringify({ mode: 'offline plan', applied: false, groups: groups.length, names: total, summary }, null, 2))
    return
  }

  const envPath = path.join(root, '.env.local')
  const env = { ...(fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {}), ...process.env }
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Nothing was written.')
  if (new URL(env.DATABASE_URL).hostname !== targetHost) throw new Error('The expected target host does not match DATABASE_URL. Nothing was written.')

  const sql = neon(env.DATABASE_URL)
  let before
  try {
    before = await sql('SELECT (SELECT count(*)::int FROM entourage_groups) AS groups, (SELECT count(*)::int FROM entourage_members) AS members', [])
  } catch {
    throw new Error('The wedding party tables are missing. Apply migrations/20261208_entourage.sql first. Nothing was written.')
  }
  if (before[0].groups > 0 || before[0].members > 0) throw new Error('Tables are not empty. Nothing was written; edit the party in /admin/entourage instead.')

  // One transaction: every group and name, or none. Each group's names are inserted in the same statement.
  const insert = `WITH g AS (INSERT INTO entourage_groups (title, side, attire, sort_order, visible) VALUES ($1, $2, $3, $4, $5) RETURNING id)
    INSERT INTO entourage_members (group_id, name, sort_order) SELECT g.id, n.name, (n.ord - 1)::int FROM g, unnest($6::text[]) WITH ORDINALITY AS n(name, ord)`
  await sql.transaction(
    groups.map((group, index) => sql(insert, [group.title, group.side, group.attire, index, group.visible, group.names])),
    { readOnly: false, fetchOptions: { signal: AbortSignal.timeout(30000) } },
  )
  const after = await sql('SELECT (SELECT count(*)::int FROM entourage_groups) AS groups, (SELECT count(*)::int FROM entourage_members) AS members, (SELECT array_agg(id ORDER BY id) FROM entourage_groups) AS ids', [])
  console.log(JSON.stringify({
    mode: 'applied', applied: true, before: before[0], after: { groups: after[0].groups, members: after[0].members },
    rollback: `DELETE FROM entourage_groups WHERE id IN (${(after[0].ids as number[]).join(', ')});`,
  }, null, 2))
}

main().catch(error => {
  console.error(SAFE.test(error?.message || '') ? error.message : 'Wedding party load did not complete. Nothing is guaranteed written; check /admin/entourage. No credentials were logged.')
  process.exitCode = 1
})
