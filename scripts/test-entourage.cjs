const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

// Compile a production module in memory. These modules are pure: no network, no database.
function load(relative, extra = {}) {
  const output = ts.transpileModule(read(relative), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const module = { exports: {} }
  const localRequire = id => (id.startsWith('./') ? load(`src/lib/entourage/${id.slice(2)}.ts`) : require(id))
  vm.runInNewContext(output, { module, exports: module.exports, require: localRequire, Math, Number, JSON, ...extra }, { filename: relative })
  return module.exports
}
const plain = value => JSON.parse(JSON.stringify(value))

// Invented names only: this repository is public.
let nextId = 1
const group = (title, side, names, over = {}) => ({
  id: nextId++, title, side, attire: null, sortOrder: over.sortOrder ?? nextId, visible: true,
  members: names.map((name, index) => ({ id: nextId * 100 + index, name, sortOrder: index })), ...over,
})

const { layoutEntourage } = load('src/lib/entourage/layout.ts')
const schemas = load('src/lib/entourage/schemas.ts')

test('layout: a bride group and the next groom group share one row, bride on the left', () => {
  const rows = plain(layoutEntourage([group('Maid of Honor', 'bride', ['Ana Cruz']), group('Best Man', 'groom', ['Ben Diaz'])]))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'pair')
  assert.equal(rows[0].left.title, 'Maid of Honor')
  assert.equal(rows[0].right.title, 'Best Man')
})

test('layout: the order the couple chose is the order shown', () => {
  const rows = plain(layoutEntourage([
    group('Second', 'both', ['B'], { sortOrder: 2 }), group('First pair L', 'bride', ['A'], { sortOrder: 0 }), group('First pair R', 'groom', ['C'], { sortOrder: 1 }),
  ]))
  assert.deepEqual(rows.map(row => row.kind), ['pair', 'wide'])
  assert.equal(rows[1].groups[0].title, 'Second')
})

test('layout: groom first still puts the bride group on the left', () => {
  const rows = plain(layoutEntourage([group('Groomsmen', 'groom', ['A'], { sortOrder: 0 }), group('Bridesmaids', 'bride', ['B'], { sortOrder: 1 })]))
  assert.equal(rows[0].left.title, 'Bridesmaids')
  assert.equal(rows[0].right.title, 'Groomsmen')
})

test('layout: a lone side keeps its own column and the other stays empty', () => {
  const [row] = plain(layoutEntourage([group('Bridesmaids', 'bride', ['A', 'B'])]))
  assert.equal(row.kind, 'pair')
  assert.equal(row.right, null)
  const [groomRow] = plain(layoutEntourage([group('Groomsmen', 'groom', ['A'])]))
  assert.equal(groomRow.left, null)
})

test('layout: small shared groups flow together; a big one gets its own row', () => {
  const rows = plain(layoutEntourage([
    group('Principal Sponsors', 'both', ['a', 'b', 'c', 'd', 'e'], { sortOrder: 0 }),
    group('Ring Bearer', 'both', ['x'], { sortOrder: 1 }), group('Bible Bearer', 'both', ['y'], { sortOrder: 2 }), group('Coin Bearer', 'both', ['z'], { sortOrder: 3 }),
    group('Flower Girls', 'both', ['p', 'q', 'r'], { sortOrder: 4 }),
  ]))
  assert.deepEqual(rows.map(row => row.groups.map(item => item.title)), [['Principal Sponsors'], ['Ring Bearer', 'Bible Bearer', 'Coin Bearer'], ['Flower Girls']])
})

test('layout: hidden groups and groups without names are never shown', () => {
  const rows = plain(layoutEntourage([
    group('Hidden', 'both', ['A'], { visible: false }), group('Empty', 'both', []), group('Blank', 'both', ['   ']), group('Shown', 'both', ['B']),
  ]))
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].groups.map(item => item.title), ['Shown'])
})

test('layout: nothing to show gives no rows', () => {
  assert.deepEqual(plain(layoutEntourage([])), [])
  assert.deepEqual(plain(layoutEntourage([group('Hidden', 'bride', ['A'], { visible: false })])), [])
})

test('layout: names keep their honorifics and order, and the input is not changed', () => {
  const input = [group('Principal Sponsors', 'both', ['Mr. Sam Reyes', 'Mrs. Tess Lim'])]
  const before = JSON.stringify(input)
  const [row] = plain(layoutEntourage(input))
  assert.deepEqual(row.groups[0].members.map(member => member.name), ['Mr. Sam Reyes', 'Mrs. Tess Lim'])
  assert.equal(JSON.stringify(input), before)
})

test('schemas: a group needs a title, a known side and at most 40 names of 120 characters', () => {
  const ok = { title: 'Bridesmaids', side: 'bride', names: ['A'] }
  assert.equal(schemas.groupInputSchema.parse(ok).visible, true)
  assert.equal(schemas.groupInputSchema.parse(ok).attire, null)
  assert.equal(schemas.groupInputSchema.parse({ ...ok, attire: '  Shades of pink ' }).attire, 'Shades of pink')
  assert.equal(schemas.groupInputSchema.parse({ ...ok, attire: '   ' }).attire, null)
  for (const bad of [{ ...ok, title: '  ' }, { ...ok, side: 'left' }, { ...ok, names: Array(41).fill('A') }, { ...ok, names: ['x'.repeat(121)] }, { ...ok, names: [''] }, { ...ok, title: 'x'.repeat(81) }, { ...ok, attire: 'x'.repeat(121) }]) {
    assert.equal(schemas.groupInputSchema.safeParse(bad).success, false, JSON.stringify(bad).slice(0, 60))
  }
  assert.equal(schemas.groupInputSchema.safeParse({ ...ok, names: Array(40).fill('A') }).success, true)
})

test('schemas: names typed one per line become a clean list', () => {
  assert.deepEqual(plain(schemas.parseNames('Ana Cruz\n  Ben Diaz  \r\n\n\nCy Eve')), ['Ana Cruz', 'Ben Diaz', 'Cy Eve'])
  assert.deepEqual(plain(schemas.parseNames('')), [])
})

test('schemas: an update needs a real id; reorder needs ids', () => {
  assert.equal(schemas.groupUpdateSchema.safeParse({ id: 3, visible: false }).success, true)
  assert.equal(schemas.groupUpdateSchema.safeParse({ id: 0 }).success, false)
  assert.equal(schemas.groupUpdateSchema.safeParse({ visible: false }).success, false)
  assert.equal(schemas.reorderSchema.safeParse({ order: [2, 1] }).success, true)
  assert.equal(schemas.reorderSchema.safeParse({ order: [0] }).success, false)
})

test('schemas: the backfill file is the same validated shape', () => {
  assert.equal(schemas.seedFileSchema.safeParse({ groups: [{ title: 'Ring Bearer', side: 'both', names: ['Kid One'] }] }).success, true)
  assert.equal(schemas.seedFileSchema.safeParse({ groups: [{ title: 'Ring Bearer', side: 'both' }] }).success, false)
})

// ─── Wiring: page, admin, migration, backfill ─────────────────────────────────
test('page: the card sits under the reception card and above the dress code, and is left out when empty', () => {
  const details = read('src/components/sections/Details.tsx')
  const reception = details.indexOf('className="reception-note"')
  const card = details.indexOf('<EntourageCard groups={entourage}/>')
  const dress = details.indexOf('className="dress-code-card"')
  assert.ok(reception > 0 && card > reception && dress > card, 'reception, then wedding party, then dress code')
  assert.match(read('src/components/sections/EntourageCard.tsx'), /if \(!rows\.length\) return null/)
  assert.match(read('src/app/page.tsx'), /getPublicEntourage\(\)/)
  assert.match(read('src/components/WeddingSite.tsx'), /entourage=\{entourage\}/)
  assert.ok(!/href: '#wedding-party'/.test(read('src/lib/constants.ts')), 'no navbar link')
})

test('page: a missing table or database error leaves the card out instead of breaking the page', () => {
  const loader = read('src/lib/entourage.ts')
  assert.match(loader, /catch \(error\)[\s\S]*return \[\]/)
  assert.match(loader, /filter\(group => group\.visible\)/)
  assert.ok(!/error\.message|console\.error\([^)]*error\)/.test(loader.replace(/error instanceof Error \? error\.name/g, '')), 'logs the error name only')
})

test('admin: every wedding party endpoint checks the admin session first', () => {
  const route = read('src/app/api/admin/entourage/route.ts')
  const handlers = route.match(/export async function (GET|POST|PATCH|PUT|DELETE)/g) || []
  assert.equal(handlers.length, 5)
  assert.equal((route.match(/if \(!await isAdminRequest\(request\)\) return unauthorized\(\)/g) || []).length, 5)
  assert.match(route, /db\.batch\(\[clear,/, 'names are replaced in one transaction')
  assert.ok(read('src/app/admin/_ui/AdminShell.tsx').includes("href: '/admin/entourage'"))
  assert.ok(fs.existsSync(path.join(root, 'src/app/admin/(panel)/entourage/page.tsx')))
})

test('migration: only creates two empty tables and an index, and is pinned by checksum', () => {
  const sql = read('migrations/20261208_entourage.sql')
  const code = sql.replace(/^\s*--.*$/gm, '')
  assert.deepEqual(code.match(/CREATE (TABLE|INDEX)[^;(]*/g).map(item => item.replace(/\s+/g, ' ').trim()), [
    'CREATE TABLE IF NOT EXISTS entourage_groups', 'CREATE TABLE IF NOT EXISTS entourage_members', 'CREATE INDEX IF NOT EXISTS entourage_members_group_idx ON entourage_members',
  ])
  assert.ok(!/\b(DROP|ALTER|UPDATE|DELETE|INSERT|TRUNCATE)\b/i.test(code.replace('ON DELETE CASCADE', '')), 'touches no existing data')
  assert.match(code, /REFERENCES entourage_groups \(id\) ON DELETE CASCADE/)
  const sha = require('node:crypto').createHash('sha256').update(sql).digest('hex')
  assert.ok(read('scripts/migrate.cjs').includes(sha), 'the runner pins this exact file')
})

test('backfill: offline by default, needs the exact host, refuses a table that already has rows', () => {
  const script = read('scripts/seed-entourage.ts')
  assert.match(script, /if \(!apply\) \{[\s\S]*offline plan[\s\S]*return/)
  assert.match(script, /Applying requires --apply --target-host/)
  assert.match(script, /hostname !== targetHost/)
  assert.match(script, /before\[0\]\.groups > 0 \|\| before\[0\]\.members > 0/)
  assert.match(script, /sql\.transaction\(/)
  assert.match(script, /rollback: `DELETE FROM entourage_groups/)
  assert.ok(!/\.json['"]/.test(script.replace(/JSON\.parse/g, '')), 'the names file is not part of the repository')
  assert.match(read('package.json'), /"db:seed-entourage": "tsx scripts\/seed-entourage\.ts"/)
})

test('phone layout: stacked groups take their own height, with one even gap', () => {
  const css = read('src/app/globals.css')
  const phone = css.slice(css.indexOf('.entourage-card{padding:48px 20px}'))
  assert.match(phone, /\.entourage-wide-grid>\.entourage-group\{flex:none\}/, 'the desktop 210px basis must not become a height when stacked')
  assert.match(phone, /\.entourage-wide-grid\{flex-direction:column;align-items:center;gap:32px\}/)
  assert.match(phone, /\.entourage-pair\{grid-template-columns:1fr;gap:32px 0\}/, 'same 32px between pair rows and shared groups')
})

test('ceremony heading: "I do" never breaks across lines', () => {
  const details = read('src/components/sections/Details.tsx')
  assert.match(details, /<em className="whitespace-nowrap">“I\u00a0do”<\/em>/, 'kept whole by a non-breaking space and no-wrap')
})
