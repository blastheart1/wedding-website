'use client'

import clsx from 'clsx'
import { motion } from 'framer-motion'
import { SectionHeader } from '@/components/ui/SectionHeader'
import { giftArtSrc, giftWashSrc, giftsView } from '@/lib/gifts'
import type { GiftArt, GiftsSettings } from '@/lib/presentation'
import { useWorldMotion } from '@/lib/site-motion'

/**
 * An optional drawing (none by default, each can be chosen in the admin).
 * The drawing beside a line, on a stroke of watercolour. Purely decorative: the words say it all.
 * Not lazy on purpose: a lazy one is only asked for on arrival, and then waits behind the photos being warmed.
 */
function Drawing({ art }: { art: GiftArt }) {
  const src = giftArtSrc(art)
  const wash = giftWashSrc(art)
  if (!src) return null
  return (
    <span className="gifts-art">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {wash && <img src={wash} alt="" className="gifts-wash" fetchPriority="low" decoding="async" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" fetchPriority="low" decoding="async" />
    </span>
  )
}

const rowClass = (art: GiftArt) => (art === 'none' ? undefined : 'gifts-drawn')

/** Gift ideas, managed in the admin. Draws nothing when switched off or empty. */
export function GiftsSection({ gifts }: { gifts: GiftsSettings }) {
  const { reduced } = useWorldMotion()
  const view = giftsView(gifts)
  if (!view) return null
  return (
    <section id="gifts" className="gifts">
      <div className="gifts-inner">
        <SectionHeader eyebrow={view.eyebrow} heading={view.heading} headingItalic={view.italic} />
        {view.intro && <p className="gifts-intro">{view.intro}</p>}
        <motion.div
          className={clsx('gifts-panels', view.wishes.length > 0 && view.funds.length > 0 && 'gifts-panels-both')}
          initial={reduced ? false : { opacity: 0, y: 18 }}
          animate={reduced ? { opacity: 1, y: 0 } : undefined}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.1 }}
          transition={{ duration: reduced ? 0 : 0.6 }}
        >
          {view.wishes.length > 0 && (
            <div className="gifts-wishes">
              {view.wishes.map((wish, index) => (
                <div key={index}>
                  {wish.title && <h3 className="font-display">{wish.title}</h3>}
                  <ul className="gifts-list">
                    {wish.ideas.map((idea, position) => <li key={position} className={rowClass(idea.art)}><Drawing art={idea.art} /><p>{idea.text}</p></li>)}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {view.funds.length > 0 && (
            <div className="gifts-funds">
              {view.fundsHeading && <h3 className="font-display">{view.fundsHeading}</h3>}
              <ul className="gifts-list">
                {view.funds.map((fund, index) => (
                  <li key={index} className={rowClass(fund.art)}>
                    <Drawing art={fund.art} />
                    <p>{fund.title && <strong>{fund.title}</strong>}{fund.title && fund.text && ' – '}{fund.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
        {view.closing && <p className="gifts-closing">{view.closing}</p>}
      </div>
    </section>
  )
}
