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

const gifts = load('src/lib/gifts.ts')
const presentation = load('src/lib/presentation.ts')
const defaults = plain(presentation.DEFAULT_GIFTS)

// ─── What guests read ─────────────────────────────────────────────────────────
test('content: the couple\'s own ideas are there from the start', () => {
  const view = plain(gifts.giftsView(presentation.DEFAULT_GIFTS))
  assert.deepEqual(view.wishes.map(wish => [wish.title, wish.ideas.length]), [['For the Bride', 4], ['For the Groom', 1]])
  assert.match(view.wishes[1].ideas[0].text, /Happy wife, happy life!/)
  assert.deepEqual(view.funds.map(fund => fund.title), ['Honeymoon Fund', 'Future Home Fund', 'Adventure Fund'])
  assert.match(view.closing, /received with grateful hearts/)
})

test('content: the wording has no emojis', () => {
  assert.doesNotMatch(JSON.stringify(defaults), /\p{Extended_Pictographic}/u)
})

test('drawings: every choice has its file, and none means no picture', () => {
  assert.equal(gifts.giftArtSrc('none'), null)
  for (const art of plain(presentation.GIFT_ART).filter(name => name !== 'none')) assert.ok(fs.existsSync(path.join(root, 'public', gifts.giftArtSrc(art))), art)
  assert.equal(presentation.giftsSchema.safeParse({ ...defaults, funds: [{ title: 'A', text: '', art: '../secret' }] }).success, false)
})

test('content: emptied parts disappear instead of leaving a bare title', () => {
  const view = plain(gifts.giftsView({ ...defaults, wishes: [{ title: 'For the Bride', ideas: [{ text: '  ', art: 'cup' }] }, defaults.wishes[1]], funds: [{ title: ' ', text: '', art: 'globe' }] }))
  assert.deepEqual(view.wishes.map(wish => wish.title), ['For the Groom'])
  assert.deepEqual(view.funds, [])
})

test('visibility: hidden when switched off, or when there is nothing left to show', () => {
  assert.ok(gifts.giftsView(presentation.DEFAULT_GIFTS))
  assert.equal(gifts.giftsView({ ...defaults, enabled: false }), null)
  assert.equal(gifts.giftsView({ ...defaults, wishes: [], funds: [] }), null)
})

// ─── Saved settings ───────────────────────────────────────────────────────────
test('settings: older saved settings get the section without losing anything', () => {
  const parsed = plain(presentation.parseSitePresentation(JSON.stringify({ showGames: true, receptionNote: 'Kept' })))
  assert.deepEqual(parsed.gifts, defaults)
  assert.equal(parsed.showGames, true)
  assert.equal(parsed.receptionNote, 'Kept')
})

test('settings: an edited section is read back exactly', () => {
  const edited = { ...defaults, enabled: false, closing: 'Thank you.', funds: [{ title: 'Books', text: 'For the shelf', art: 'none' }] }
  assert.deepEqual(plain(presentation.parseSitePresentation(JSON.stringify({ gifts: edited })).gifts), edited)
})

test('settings: unknown keys, too many entries and over-long text are refused', () => {
  const ok = value => presentation.giftsSchema.safeParse(value).success
  assert.equal(ok(defaults), true)
  assert.equal(ok({ ...defaults, extra: 1 }), false)
  assert.equal(ok({ ...defaults, intro: 'x'.repeat(601) }), false)
  assert.equal(ok({ ...defaults, wishes: Array(presentation.MAX_WISHES + 1).fill(defaults.wishes[0]) }), false)
  assert.equal(ok({ ...defaults, funds: Array(presentation.MAX_FUNDS + 1).fill(defaults.funds[0]) }), false)
})

// ─── Wiring ───────────────────────────────────────────────────────────────────
test('page: the section sits after the RSVP scene and before the FAQ, fed by the settings', () => {
  const site = read('src/components/WeddingSite.tsx')
  const at = ['<WeddingJourney ', '<GiftsSection gifts={config.presentation.gifts} />', '<FAQSection '].map(tag => site.indexOf(tag))
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], String(at))
  const section = read('src/components/sections/GiftsSection.tsx')
  assert.match(section, /const view = giftsView\(gifts\)/)
  assert.match(section, /if \(!view\) return null/)
  assert.match(section, /id="gifts"/)
})

test('admin: every part can be edited and only the gifts part of the settings changes', () => {
  assert.match(read('src/app/admin/_ui/AdminShell.tsx'), /\/admin\/gifts/)
  assert.ok(fs.existsSync(path.join(root, 'src/app/admin/(panel)/gifts/page.tsx')))
  const view = read('src/app/admin/(panel)/gifts/_components/GiftsView.tsx')
  assert.match(view, /\{ \.\.\.previous, gifts: \{ \.\.\.previous\.gifts, \.\.\.patch \} \}/)
  for (const key of ['enabled', 'eyebrow', 'heading', 'italic', 'intro', 'wishes', 'fundsHeading', 'funds', 'closing']) assert.ok(view.includes(key), key)
})

test('text only: no drawing or watercolour is shown unless one is chosen in the admin', () => {
  for (const item of [...defaults.wishes.flatMap(wish => wish.ideas), ...defaults.funds]) assert.equal(item.art, 'none', item.text)
  assert.match(read('src/components/sections/GiftsSection.tsx'), /if \(!src\) return null/)
})

test('drawings, when chosen: asked for with the page, quietly, so they are never stuck behind the photo warming', () => {
  const images = read('src/components/sections/GiftsSection.tsx').match(/<img [^>]*>/g)
  assert.equal(images.length, 2, 'the watercolour and the drawing')
  for (const image of images) {
    assert.doesNotMatch(image, /loading="lazy"/)
    assert.match(image, /fetchPriority="low"/)
    assert.match(image, /alt=""/)
  }
})

test('watercolour: kept on file for every drawing', () => {
  assert.equal(gifts.giftWashSrc('none'), null)
  for (const art of plain(presentation.GIFT_ART).filter(name => name !== 'none')) assert.ok(fs.existsSync(path.join(root, 'public', gifts.giftWashSrc(art))), art)
})

test('colours: a light ground, and lettering that reads easily on it', () => {
  const css = read('src/app/globals.css')
  const luminance = name => {
    const hex = css.match(new RegExp(`--gifts-${name}:#([0-9a-f]{6})`))[1]
    const [r, g, b] = [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  assert.ok(luminance('ground') > 0.7, 'light, not dark')
  for (const ink of ['title', 'text']) assert.ok((luminance('ground') + 0.05) / (luminance(ink) + 0.05) >= 4.5, ink)
})

test('menu: Gifts sits before the FAQ, and disappears when the section is off', () => {
  const links = [...read('src/lib/constants.ts').matchAll(/href: '(#\w+)'/g)].map(match => match[1])
  assert.deepEqual(links, ['#story', '#details', '#gallery', '#gifts', '#faq', '#rsvp'])
  assert.match(read('src/components/sections/Navbar.tsx'), /l\.href !== '#gifts' \|\| hasGifts/)
})

test('menu: the phone menu has a solid background behind its links', () => {
  const navbar = read('src/components/sections/Navbar.tsx')
  assert.match(navbar, /top-\[76px\][^\n]*\n\s*'bg-cream',/)
})
