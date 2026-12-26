import type { GiftArt, GiftsSettings } from './presentation'

/** What guests see, or null when the section is off or has no ideas and no funds left. */
export function giftsView(gifts: GiftsSettings): GiftsSettings | null {
  if (!gifts.enabled) return null
  const wishes = gifts.wishes
    .map(wish => ({ title: wish.title.trim(), ideas: wish.ideas.map(idea => ({ ...idea, text: idea.text.trim() })).filter(idea => idea.text) }))
    .filter(wish => wish.ideas.length > 0)
  const funds = gifts.funds
    .map(fund => ({ ...fund, title: fund.title.trim(), text: fund.text.trim() }))
    .filter(fund => fund.title || fund.text)
  if (!wishes.length && !funds.length) return null
  return { ...gifts, wishes, funds }
}

type Wash = 'apricot' | 'lilac' | 'sage' | 'rose' | 'butter' | 'sky' | 'blush' | 'lagoon'

/** The watercolour behind each drawing, in the colours of the site's own palette. */
const WASHES: Record<Exclude<GiftArt, 'none'>, Wash> = {
  saucepan: 'apricot', 'rolling-pin': 'apricot', valise: 'lilac', cup: 'sage', teapot: 'sage',
  peony: 'rose', tulip: 'rose', armchair: 'lilac', ring: 'butter', steamship: 'sky', airplane: 'sky', gondola: 'lagoon',
  house: 'blush', globe: 'lagoon', compass: 'lagoon', hammock: 'sage', 'tandem-bike': 'butter', 'family-home': 'blush', bungalow: 'blush',
}

export function giftWashSrc(art: GiftArt): string | null {
  return art === 'none' ? null : `/wedding/gifts/wash-${WASHES[art]}.webp`
}

/** The drawing's address, or null when none was chosen. */
export function giftArtSrc(art: GiftArt): string | null {
  return art === 'none' ? null : `/wedding/gifts/${art}.webp`
}
