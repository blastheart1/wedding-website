'use client'

import { motion } from 'framer-motion'
import { useWorldMotion } from '@/lib/site-motion'
import { layoutEntourage, type EntourageGroup } from '@/lib/entourage/layout'

function Group({ group }: { group: EntourageGroup }) {
  return (
    <div className="entourage-group">
      <h4 className="font-display">{group.title}</h4>
      {group.attire && <p className="entourage-attire">Attire: {group.attire}</p>}
      <ul className={group.members.length > 4 ? 'entourage-names entourage-names-long' : 'entourage-names'}>
        {group.members.map(member => <li key={member.id}>{member.name}</li>)}
      </ul>
    </div>
  )
}

/** The wedding party, managed in the admin. Draws nothing when there is nothing to show. */
export function EntourageCard({ groups }: { groups: EntourageGroup[] }) {
  const { reduced } = useWorldMotion()
  const rows = layoutEntourage(groups)
  if (!rows.length) return null
  return (
    <motion.article
      id="wedding-party"
      className="entourage-card"
      aria-labelledby="wedding-party-title"
      initial={reduced ? false : { opacity: 0, y: 18 }}
      animate={reduced ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={reduced ? { duration: 0 } : { duration: 0.6 }}
    >
      <p className="detail-kicker">The wedding party</p>
      <h3 id="wedding-party-title" className="font-display">The people who <em>stand with us</em></h3>
      {rows.map((row, index) => row.kind === 'pair' ? (
        <div key={index} className="entourage-pair">
          <div className="entourage-side">{row.left && <Group group={row.left} />}</div>
          <div className="entourage-side">{row.right && <Group group={row.right} />}</div>
        </div>
      ) : (
        <div key={index} className={row.groups.length > 1 ? 'entourage-wide entourage-wide-grid' : 'entourage-wide'}>
          {row.groups.map(group => <Group key={group.id} group={group} />)}
        </div>
      ))}
    </motion.article>
  )
}
