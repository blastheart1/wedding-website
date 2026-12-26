// Guarded, additive backfill for the story film. Run with:
//   npm run db:seed-story-film -- --file=<video path> --snapshot=<where to save the previous settings>
// Default is an offline plan: nothing is uploaded and nothing is written.
// Applying requires --apply and --target-host=<exact database hostname>. It uploads a COPY of the video
// (the original file is only read, and an existing upload is never overwritten), then sets ONE key,
// storyFilm, inside the one site settings row. Everything else in the settings is kept as it was.
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { neon } from '@neondatabase/serverless'
import { v2 as cloudinary } from 'cloudinary'
import { DEFAULT_STORY_FILM, sitePresentationSchema, storyFilmSchema } from '../src/lib/presentation'

const root = path.resolve(__dirname, '..')
const PUBLIC_ID = 'wedding/story/story-film'
const SAFE = /^(Use --file|Applying requires|Choose the|Invalid|DATABASE_URL is missing|Cloudinary settings|The expected target|The story film is already|The settings changed|There is not exactly)/

async function main() {
  const args = process.argv.slice(2)
  const valueOf = (prefix: string) => args.find(arg => arg.startsWith(prefix))?.slice(prefix.length)
  const apply = args.includes('--apply')
  const targetHost = valueOf('--target-host=')
  const file = valueOf('--file=')
  const snapshot = valueOf('--snapshot=')
  if (args.some(arg => arg !== '--apply' && !/^--(target-host|file|snapshot)=/.test(arg))) {
    throw new Error('Use --file=<video> for the offline plan, or add --apply --target-host=<exact database hostname> --snapshot=<path>.')
  }
  if (!file) throw new Error('Choose the video to load with --file=<path>.')
  const source = path.resolve(file)
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) throw new Error('Invalid file: the video was not found.')
  const bytes = fs.statSync(source).size
  if (apply && !targetHost) throw new Error('Applying requires --apply --target-host=<exact database hostname>. Nothing was written.')
  if (apply && !snapshot) throw new Error('Applying requires --snapshot=<path> to save the previous settings first. Nothing was written.')

  if (!apply) {
    console.log(JSON.stringify({
      mode: 'offline plan', applied: false,
      willUpload: { publicId: PUBLIC_ID, resourceType: 'video', megabytes: Math.round((bytes / 1048576) * 10) / 10, overwrite: false, original: 'only read, never changed' },
      willSet: { table: 'wedding_config', column: 'site_presentation', key: 'storyFilm', value: { ...DEFAULT_STORY_FILM, enabled: true, url: '<uploaded address>' }, otherKeys: 'kept exactly as they are' },
    }, null, 2))
    return
  }

  const envPath = path.join(root, '.env.local')
  const env = { ...(fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {}), ...process.env }
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Nothing was written.')
  if (new URL(env.DATABASE_URL).hostname !== targetHost) throw new Error('The expected target host does not match DATABASE_URL. Nothing was written.')
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) throw new Error('Cloudinary settings are missing. Nothing was written.')
  cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true })

  const sql = neon(env.DATABASE_URL)
  const rows = await sql('SELECT id, site_presentation FROM wedding_config ORDER BY id', [])
  if (rows.length !== 1) throw new Error('There is not exactly one settings row. Nothing was written.')
  const { id, site_presentation: raw } = rows[0] as { id: number; site_presentation: string | null }
  const previous: Record<string, unknown> = raw ? JSON.parse(raw) : {}
  if ((previous.storyFilm as { url?: string } | undefined)?.url) throw new Error('The story film is already set. Edit it in /admin/story instead. Nothing was written.')

  // The previous value is saved before anything changes, outside the repository, for the undo statement.
  fs.writeFileSync(path.resolve(snapshot as string), JSON.stringify({ id, site_presentation: raw }, null, 2), { flag: 'wx' })

  // Upload a copy. An existing upload with this name is reused, never replaced.
  let url: string
  try {
    url = (await cloudinary.api.resource(PUBLIC_ID, { resource_type: 'video' })).secure_url as string
  } catch {
    url = (await cloudinary.uploader.upload(source, { resource_type: 'video', public_id: PUBLIC_ID, overwrite: false, unique_filename: false })).secure_url as string
  }

  const storyFilm = storyFilmSchema.parse({ ...DEFAULT_STORY_FILM, enabled: true, url })
  const next = { ...previous, storyFilm }
  if (!sitePresentationSchema.partial().safeParse(next).success) throw new Error('Invalid settings: the result did not pass validation. Nothing was written.')
  const updated = await sql(
    'UPDATE wedding_config SET site_presentation = $1 WHERE id = $2 AND site_presentation IS NOT DISTINCT FROM $3 RETURNING id',
    [JSON.stringify(next), id, raw],
  )
  if (updated.length !== 1) throw new Error('The settings changed while this ran. Nothing was written; run it again.')

  const [after] = await sql('SELECT count(*)::int AS rows FROM wedding_config', [])
  console.log(JSON.stringify({
    mode: 'applied', applied: true, rows: after.rows, publicId: PUBLIC_ID, snapshot: path.resolve(snapshot as string),
    rollback: `UPDATE wedding_config SET site_presentation = <site_presentation from the snapshot file> WHERE id = ${id};`,
  }, null, 2))
}

main().catch(error => {
  console.error(SAFE.test(error?.message || '') ? error.message : 'Story film load did not complete. Nothing is guaranteed written; check /admin/story. No credentials were logged.')
  process.exitCode = 1
})
