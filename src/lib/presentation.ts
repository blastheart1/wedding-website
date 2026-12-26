import { z } from 'zod'

const httpsUrl = z.string().max(2048).refine(value => {
  if (!value) return true
  try { return new URL(value).protocol === 'https:' } catch { return false }
}, 'Use a valid HTTPS URL or leave blank')
const imageUrl = z.string().max(2048).refine(value =>
  /^\/(?!\/)[^\\\s]*$/.test(value) || httpsUrl.safeParse(value).success && value !== '',
'Use a local /image path or HTTPS URL')
const mapEmbedUrl = httpsUrl.refine(value => {
  if (!value) return true
  try {
    const url = new URL(value)
    return ['maps.google.com', 'www.google.com'].includes(url.hostname) && url.pathname.startsWith('/maps')
  } catch { return false }
}, 'Use a Google Maps embed URL')

/**
 * The single instax film in the story section: a video, how it is framed, and the part of it that plays.
 * An end of 0 means "to the end of the video"; zoom and focus only change how it is shown, never the file.
 */
/** A video address: an https address, or a path on this site such as /wedding/clip.mp4. Empty means none. */
const videoUrl = z.string().max(2048).refine(
  value => value === '' || /^\/(?!\/)[^\\\s]*$/.test(value) || httpsUrl.safeParse(value).success,
  'Use an HTTPS address or a path on this site',
)

export const storyFilmSchema = z.object({
  enabled: z.boolean(),
  url: videoUrl,
  startSeconds: z.number().min(0).max(36000),
  endSeconds: z.number().min(0).max(36000),
  zoom: z.number().min(1).max(3),
  focusX: z.number().min(0).max(100),
  focusY: z.number().min(0).max(100),
  caption: z.string().max(120),
}).strict().refine(film => film.endSeconds === 0 || film.endSeconds >= film.startSeconds + 0.5, 'The end must be at least half a second after the start')
export type StoryFilmSettings = z.infer<typeof storyFilmSchema>

export const DEFAULT_STORY_FILM: StoryFilmSettings = { enabled: false, url: '', startSeconds: 0, endSeconds: 0, zoom: 1, focusX: 50, focusY: 50, caption: '' }

export const MAX_WISHES = 4
export const MAX_IDEAS = 10
export const MAX_FUNDS = 6

/** Pen-and-ink drawings in public/wedding/gifts that can sit beside a gift idea or a fund. */
export const GIFT_ART = ['none', 'saucepan', 'rolling-pin', 'valise', 'cup', 'teapot', 'peony', 'tulip', 'armchair', 'ring', 'steamship', 'airplane', 'gondola', 'house', 'globe', 'compass', 'hammock', 'tandem-bike', 'family-home', 'bungalow'] as const
const giftArt = z.enum(GIFT_ART)

/** Gift ideas for guests. Anything left empty is not shown. */
export const giftsSchema = z.object({
  enabled: z.boolean(),
  eyebrow: z.string().max(60),
  heading: z.string().max(80),
  italic: z.string().max(80),
  intro: z.string().max(600),
  wishes: z.array(z.object({
    title: z.string().max(80),
    ideas: z.array(z.object({ text: z.string().max(300), art: giftArt }).strict()).max(MAX_IDEAS),
  }).strict()).max(MAX_WISHES),
  fundsHeading: z.string().max(120),
  funds: z.array(z.object({ title: z.string().max(80), text: z.string().max(400), art: giftArt }).strict()).max(MAX_FUNDS),
  closing: z.string().max(600),
}).strict()
export type GiftsSettings = z.infer<typeof giftsSchema>
export type GiftArt = z.infer<typeof giftArt>

export const DEFAULT_GIFTS: GiftsSettings = {
  enabled: true,
  eyebrow: 'Gift ideas',
  heading: 'A Little Something',
  italic: 'for the Newlyweds',
  intro: 'For those who wish to give a little something, we’ve put together a few ideas inspired by our interests and the things we love.',
  wishes: [
    { title: 'For the Bride', ideas: [
      { text: 'Anything for cooking and baking (kitchen tools, bakeware, etc.)', art: 'none' },
      { text: 'Luggage, Travel essentials and accessories', art: 'none' },
      { text: 'Coffee/matcha and cozy reading accessories', art: 'none' },
      { text: 'Self-care essentials', art: 'none' },
    ] },
    { title: 'For the Groom', ideas: [
      { text: 'Anything that makes his wife happy. Happy wife, happy life!', art: 'none' },
    ] },
  ],
  fundsHeading: 'If You’d Rather Give Towards Our Dreams...',
  funds: [
    { title: 'Honeymoon Fund', text: 'Help us make unforgettable memories on our first adventure as husband and wife.', art: 'none' },
    { title: 'Future Home Fund', text: 'Help us build a place we can finally call our own.', art: 'none' },
    { title: 'Adventure Fund', text: 'For all the trips, experiences, and destinations we hope to explore together.', art: 'none' },
  ],
  closing: 'Whatever you choose to give, please know that it will be received with grateful hearts.\nThank you for being part of our happily ever after!',
}

export const sitePresentationSchema = z.object({
  ceremonyAddress: z.string().max(2000),
  ceremonyMapUrl: httpsUrl,
  ceremonyMapEmbedUrl: mapEmbedUrl,
  ceremonyAlias: z.string().max(255),
  // Optional line under the dress code heading. Empty hides it.
  dressDescription: z.string().max(5000),
  dressWomen: z.string().max(2000),
  dressMen: z.string().max(2000),
  dressRestrictions: z.string().max(5000),
  dressAvoidAttire: z.string().max(1000),
  dressChurch: z.string().max(1000),
  receptionNote: z.string().max(2000),
  footerContactEmail: z.union([z.literal(''), z.string().email().max(255)]),
  footerContactUrl: httpsUrl,
  // The quiz and bouquet games are hidden unless the couple turns them on.
  showGames: z.boolean(),
  // The hero "Watch our story" button (plays the video with sound) stays hidden until the couple turns it on.
  showStoryVideo: z.boolean(),
  // The RSVP buttons (opening screen and closing scene) stay hidden until the couple turns them on.
  showRsvpButton: z.boolean(),
  // One instax film with a video replaces the six photos in the story section when switched on.
  storyFilm: storyFilmSchema,
  gifts: giftsSchema,
  // Link preview shown when the site address is shared. Empty values use the automatic card.
  shareTitle: z.string().max(120),
  shareDescription: z.string().max(240),
  shareImageUrl: httpsUrl,
  ceremonyImages: z.array(z.object({ src: imageUrl, alt: z.string().max(500), label: z.string().max(100) }).strict()).max(12),
}).strict()
export type SitePresentation = z.infer<typeof sitePresentationSchema>

// Copy and photographs from the approved revision-11 preview, not database seed overrides.
export const DEFAULT_PRESENTATION: SitePresentation = {
  ceremonyAddress: 'Sitio Old Boso-Boso, Barangay San Jose\nAntipolo City, Rizal, Philippines',
  ceremonyMapUrl: 'https://maps.app.goo.gl/Y5ppxwv5Dm8Jqj1LA',
  ceremonyMapEmbedUrl: 'https://maps.google.com/maps?q=Nuestra%20Se%C3%B1ora%20de%20la%20Annunciata%20Parish%20Church%20Old%20Bosoboso%20Church%20Antipolo&t=m&z=16&output=embed',
  ceremonyAlias: 'Old Bosoboso Church',
  dressDescription: '',
  dressWomen: 'Wear whatever makes you feel confident and beautiful! We love soft and pastel tones inspired by our palette. Any style or print you feel amazing in is welcome.',
  dressMen: 'Wear a long-sleeved button-up shirt with a tie that matches our palette, dress slacks, and dress shoes.',
  dressRestrictions: 'Black, white, red, and earth tones including brown, beige, cream, rust, and similar shades.\nGuests wearing these colors will not be admitted to the celebration.',
  dressAvoidAttire: 'Slippers, shorts, T-shirts, mini-dresses, and caps.',
  dressChurch: 'Please choose an outfit suitable for a church ceremony.',
  receptionNote: 'Details may be shared on the wedding day.',
  footerContactEmail: 'antonioluis.santos1@gmail.com',
  footerContactUrl: 'https://codebyluis.dev',
  showGames: false,
  showStoryVideo: false,
  showRsvpButton: false,
  storyFilm: { ...DEFAULT_STORY_FILM },
  gifts: DEFAULT_GIFTS,
  shareTitle: '',
  shareDescription: '',
  shareImageUrl: '',
  ceremonyImages: [
    { src: '/wedding/church-1.jpg', alt: 'Front view of Old Bosoboso Church, framed by trees', label: 'The church' },
    { src: '/wedding/church-2.jpg', alt: 'Stone façade and entrance of Old Bosoboso Church', label: 'The façade' },
    { src: '/wedding/church-3.jpg', alt: 'Interior of Old Bosoboso Church', label: 'The interior' },
  ],
}

export function parseSitePresentation(raw: string | null | undefined): SitePresentation {
  if (!raw) return structuredClone(DEFAULT_PRESENTATION)
  try {
    const parsed = sitePresentationSchema.partial().safeParse(JSON.parse(raw))
    if (parsed.success) return { ...structuredClone(DEFAULT_PRESENTATION), ...parsed.data }
  } catch { /* Invalid legacy JSON uses validated presentation defaults only. */ }
  return structuredClone(DEFAULT_PRESENTATION)
}
