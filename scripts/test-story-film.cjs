const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

// Compile a production module in memory. These modules are pure: no network, no database.
function load(relative) {
  const output = ts.transpileModule(read(relative), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const module = { exports: {} }
  vm.runInNewContext(output, { module, exports: module.exports, require, Math, Number, JSON, URL, structuredClone }, { filename: relative })
  return module.exports
}
const plain = value => JSON.parse(JSON.stringify(value))

const film = load('src/lib/story-film.ts')
const presentation = load('src/lib/presentation.ts')
const media = load('src/lib/media.ts')
const valid = { enabled: true, url: 'https://res.cloudinary.com/demo/video/upload/v1/wedding/story/clip.mp4', startSeconds: 2, endSeconds: 12.5, zoom: 1.5, focusX: 30, focusY: 70, caption: 'Our story' }

// ─── Crop ─────────────────────────────────────────────────────────────────────
test('crop: centred at no zoom leaves the picture as it is', () => {
  assert.deepEqual(plain(film.filmCropStyle({ zoom: 1, focusX: 50, focusY: 50 })), { objectPosition: '50% 50%', transform: 'scale(1)', transformOrigin: '50% 50%' })
})

test('crop: zoom grows around the chosen point and x and y are not mixed up', () => {
  assert.deepEqual(plain(film.filmCropStyle({ zoom: 2, focusX: 10, focusY: 90 })), { objectPosition: '10% 90%', transform: 'scale(2)', transformOrigin: '10% 90%' })
})

test('crop: out-of-range values are held inside the frame', () => {
  const style = plain(film.filmCropStyle({ zoom: 9, focusX: -20, focusY: 400 }))
  assert.equal(style.transform, 'scale(3)')
  assert.equal(style.objectPosition, '0% 100%')
  assert.equal(plain(film.filmCropStyle({ zoom: 0.2, focusX: NaN, focusY: 50 })).transform, 'scale(1)')
})

test('crop: dragging the picture right shows more of its left side, and stays inside 0 to 100', () => {
  assert.deepEqual(plain(film.dragFocus({ focusX: 50, focusY: 50 }, { dx: 40, dy: 0 }, { width: 400, height: 500 })), { focusX: 40, focusY: 50 })
  assert.deepEqual(plain(film.dragFocus({ focusX: 5, focusY: 95 }, { dx: 400, dy: -500 }, { width: 400, height: 500 })), { focusX: 0, focusY: 100 })
})

// ─── Range ────────────────────────────────────────────────────────────────────
test('range: no end set plays to the end of the video', () => {
  assert.deepEqual(plain(film.playRange({ startSeconds: 0, endSeconds: 0 }, 31.4)), { start: 0, end: 31.4 })
  assert.deepEqual(plain(film.playRange({ startSeconds: 3, endSeconds: 10 }, 31.4)), { start: 3, end: 10 })
})

test('range: start and end are kept inside the video, at least half a second apart', () => {
  assert.deepEqual(plain(film.playRange({ startSeconds: 40, endSeconds: 50 }, 31.4)), { start: 30.9, end: 31.4 })
  assert.deepEqual(plain(film.playRange({ startSeconds: 5, endSeconds: 5.1 }, 31.4)), { start: 5, end: 5.5 })
  assert.deepEqual(plain(film.playRange({ startSeconds: 5, endSeconds: 99 }, 31.4)), { start: 5, end: 31.4 })
  assert.deepEqual(plain(film.playRange({ startSeconds: -3, endSeconds: 4 }, 31.4)), { start: 0, end: 4 })
})

test('range: before the length is known the saved numbers are used as they are', () => {
  assert.deepEqual(plain(film.playRange({ startSeconds: 2, endSeconds: 9 }, 0)), { start: 2, end: 9 })
  const open = film.playRange({ startSeconds: 2, endSeconds: 0 }, 0)
  assert.equal(open.start, 2)
  assert.equal(open.end, Infinity)
})

test('loop: jumps back to the start at the end, and when the playhead is before the start', () => {
  assert.equal(film.nextPlayhead(5, 2, 10), null)
  assert.equal(film.nextPlayhead(10, 2, 10), 2)
  assert.equal(film.nextPlayhead(11, 2, 10), 2)
  assert.equal(film.nextPlayhead(0.5, 2, 10), 2)
  assert.equal(film.nextPlayhead(1.9, 2, 10), null, 'a small difference is left alone so seeking is not retriggered')
})

test('time: shown as minutes, seconds and tenths', () => {
  assert.equal(film.formatTime(0), '0:00.0')
  assert.equal(film.formatTime(31.44), '0:31.4')
  assert.equal(film.formatTime(75.06), '1:15.1')
  assert.equal(film.formatTime(NaN), '0:00.0')
})

// ─── Setting ──────────────────────────────────────────────────────────────────
test('setting: off by default; an older saved value without it stays off', () => {
  assert.equal(presentation.DEFAULT_PRESENTATION.storyFilm.enabled, false)
  assert.equal(presentation.DEFAULT_PRESENTATION.storyFilm.url, '')
  assert.equal(presentation.parseSitePresentation(null).storyFilm.enabled, false)
  assert.equal(presentation.parseSitePresentation(JSON.stringify({ showGames: true })).storyFilm.enabled, false)
  assert.equal(presentation.parseSitePresentation(JSON.stringify({ storyFilm: valid })).storyFilm.caption, 'Our story')
})

test('setting: a full valid film is accepted; the rest of the settings are untouched', () => {
  assert.equal(presentation.storyFilmSchema.safeParse(valid).success, true)
  const kept = presentation.parseSitePresentation(JSON.stringify({ storyFilm: valid, receptionNote: 'Kept' }))
  assert.equal(kept.receptionNote, 'Kept')
  assert.equal(kept.storyFilm.focusY, 70)
})

test('setting: bad values are refused', () => {
  const bad = patch => presentation.storyFilmSchema.safeParse({ ...valid, ...patch }).success
  assert.equal(bad({ zoom: 0.9 }), false)
  assert.equal(bad({ zoom: 3.1 }), false)
  assert.equal(bad({ focusX: -1 }), false)
  assert.equal(bad({ focusY: 101 }), false)
  assert.equal(bad({ startSeconds: -1 }), false)
  assert.equal(bad({ url: 'http://example.com/a.mp4' }), false)
  assert.equal(bad({ url: 'javascript:alert(1)' }), false)
  assert.equal(bad({ url: '//example.com/a.mp4' }), false, 'no protocol-relative addresses')
  assert.equal(bad({ url: '/wedding/story-film.mp4' }), true, 'a path on this site is allowed')
  assert.equal(bad({ caption: 'x'.repeat(121) }), false)
  assert.equal(bad({ enabled: 'yes' }), false)
  assert.equal(bad({ startSeconds: 10, endSeconds: 10.2 }), false, 'end must be at least half a second after the start')
  assert.equal(bad({ startSeconds: 0, endSeconds: 0 }), true, 'no end means the whole video')
  assert.equal(bad({ url: '' }), true)
  assert.equal(presentation.sitePresentationSchema.safeParse({ ...plain(presentation.DEFAULT_PRESENTATION), storyFilm: { ...valid, extra: 1 } }).success, false, 'unknown keys are refused')
})

// ─── Delivery ─────────────────────────────────────────────────────────────────
test('delivery: a Cloudinary video gets a still poster from the start frame; other addresses get none', () => {
  const url = 'https://res.cloudinary.com/demo/video/upload/v1700000000/wedding/story/clip.mp4'
  assert.equal(media.filmPosterUrl(url, 2.34), 'https://res.cloudinary.com/demo/video/upload/so_2.3,w_720,c_limit,q_auto,f_jpg/v1700000000/wedding/story/clip.jpg')
  assert.equal(media.filmPosterUrl('https://example.com/clip.mp4', 2), undefined)
  assert.equal(media.filmPosterUrl('', 2), undefined)
})

// ─── Wiring ───────────────────────────────────────────────────────────────────
test('page: the film replaces the photo grid only when switched on with a video; the grid is the fallback', () => {
  const story = read('src/components/sections/Story.tsx')
  assert.match(story, /const filmOn = film\.enabled && film\.url !== ''/)
  assert.match(story, /filmOn \? \(/)
  assert.match(read('src/components/WeddingSite.tsx'), /film=\{config\.presentation\.storyFilm\}/)
  assert.match(story, /if \(filmOn\) return/, 'the photos are not fetched while the film shows')
})

test('film: muted, inline, paused when off-screen or when motion is reduced, loops by the chosen range', () => {
  const source = read('src/components/sections/StoryFilm.tsx')
  assert.match(source, /<video[\s\S]*?\n\s+muted\n[\s\S]*?\/>/, 'the video element is muted')
  assert.match(source, /element\.muted = true/, 'and stays muted when played from code')
  assert.match(source, /\n\s+playsInline\n/)
  assert.match(source, /aria-hidden="true"/)
  assert.match(source, /if \(reduced \|\| !visible\)/)
  assert.match(source, /nextPlayhead\(/)
  assert.match(source, /if \(element\.paused && now - lastTry > 500\)/, 'asks again when a browser leaves the video paused')
  assert.match(source, /filmCropStyle\(/)
  assert.ok(!/\bcontrols\b/.test(source.replace(/data-controls/g, '')), 'no player controls on the page')
})

test('admin: the editor drags the framing, sets zoom and start/end, and uploads or removes the video', () => {
  const editor = read('src/app/admin/(panel)/story/_components/StoryFilmEditor.tsx')
  for (const label of ['Zoom', 'Left / right', 'Up / down', 'Start', 'End']) assert.ok(editor.includes(label), label)
  assert.match(editor, /onFocusChange=\{focus => update\(focus\)\}/, 'the preview picture can be dragged to frame it')
  assert.match(read('src/components/sections/StoryFilm.tsx'), /dragFocus\(film,/)
  assert.match(editor, /uploadVideo\(/)
  assert.match(editor, /checked=\{film\.enabled\}/)
  assert.match(read('src/app/admin/(panel)/story/_components/StoryView.tsx'), /<StoryFilmEditor /)
  assert.match(read('src/app/admin/_lib/api.ts'), /\/video\/upload/)
})

test('backfill: offline by default, copies the file without touching it, never overwrites, changes one key only', () => {
  const script = read('scripts/seed-story-film.ts')
  assert.match(script, /if \(!apply\) \{[\s\S]*offline plan[\s\S]*return/)
  assert.match(script, /Applying requires --apply --target-host/)
  assert.match(script, /hostname !== targetHost/)
  assert.match(script, /overwrite: false/)
  assert.match(script, /resource_type: 'video'/)
  assert.match(script, /\{ \.\.\.previous, storyFilm/, 'only the storyFilm key is merged in')
  assert.match(script, /IS NOT DISTINCT FROM/, 'the write fails if the settings changed meanwhile')
  assert.ok(!/writeFileSync\([^)]*file\b/.test(script.replace(/snapshot/g, '')), 'the source video is only read')
  assert.ok(!/unlink|rmSync|rename/.test(script), 'nothing is deleted or moved')
  assert.match(read('package.json'), /"db:seed-story-film": "tsx scripts\/seed-story-film\.ts"/)
})
