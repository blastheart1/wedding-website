import type { StoryChapter, SectionHeadings } from '@/types'

// ─── Default wedding config (used as fallback when DB is unavailable) ─────────
export const DEFAULT_CONFIG = {
  partner1:       'Luis',
  partner2:       'Bee',
  weddingDate:    '2027-02-27',
  ceremonyTime:   '2:00 PM',
  receptionTime:  '6:00 PM',
  ceremonyVenue:  'TBA',
  receptionVenue: 'TBA',
  location:       'TBA',
  dressCode:      'Garden formal — spring & pastel tones',
  hotelName:      'TBA',
  hotelCode:      'LUISBEE2027',
  hotelDiscount:  '20%',
  guestNotes:     '',
  rsvpDeadline:   'January 27, 2027',
  heroVideoUrl:   '',
  heroBgUrl:      '',
  storyBgUrl:     '',
  countdownBgUrl: '',
  detailsBgUrl:   '',
  galleryBgUrl:   '',
  faqBgUrl:       '',
  rsvpBgUrl:      '',
  rsvpAccessMode: 'open' as const,
}

// ─── Story chapters (instax section) ─────────────────────────────────────────
// Edit captions and emojis here to match Luis & Bee's real story.
export const STORY_CHAPTERS: StoryChapter[] = [
  { id: 1, emoji: '☕', caption: 'The beginning of everything',    stamp: 'Chapter I',    bg: 'bg-petal',    rotate: '-4',   delay: 0   },
  { id: 2, emoji: '🌿', caption: 'Adventures, big and small',     stamp: 'Chapter II',   bg: 'bg-sage',     rotate: '2.5',  delay: 140 },
  { id: 3, emoji: '✈️', caption: 'Exploring the world together',  stamp: 'Chapter III',  bg: 'bg-lavender', rotate: '-1.5', delay: 280 },
  { id: 4, emoji: '🎉', caption: 'Every season, better together', stamp: 'Chapter IV',   bg: 'bg-peach',    rotate: '3.5',  delay: 80  },
  { id: 5, emoji: '💍', caption: 'He asked. She said yes.',       stamp: 'The Proposal', bg: 'bg-blush',    rotate: '-5',   delay: 220 },
  { id: 6, emoji: '🌸', caption: 'Feb 27, 2027 — forever begins', stamp: 'Chapter ∞',    bg: 'bg-sage',     rotate: '4',    delay: 360 },
]

// ─── Default section headings ─────────────────────────────────────────────────
export const DEFAULT_SECTION_HEADINGS: SectionHeadings = {
  story:     { eyebrow: 'Luis & Bee',     heading: 'A story worth',  italic: 'telling'  },
  countdown: { eyebrow: 'Counting down',  heading: 'Until we say',   italic: 'forever'  },
  details:   { eyebrow: 'Event Details',  heading: 'Mark your',      italic: 'calendar' },
  gallery:   { eyebrow: 'Luis & Bee',     heading: 'Moments we',     italic: 'cherish'  },
  faq:       { eyebrow: 'Questions?',     heading: 'Everything you', italic: 'need to know' },
  rsvp:      { eyebrow: "You're invited", heading: 'Will you',       italic: 'join us?' },
}

// ─── Nav links ────────────────────────────────────────────────────────────────
export const NAV_LINKS = [
  { label: 'Story',   href: '#story'   },
  { label: 'Details', href: '#details' },
  { label: 'Gallery', href: '#gallery' },
  { label: 'Gifts',   href: '#gifts'   },
  { label: 'FAQ',     href: '#faq'     },
  { label: 'RSVP',   href: '#rsvp'    },
]
