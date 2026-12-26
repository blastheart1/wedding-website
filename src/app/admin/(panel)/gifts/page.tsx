import type { Metadata } from 'next'
import { GiftsView } from './_components/GiftsView'

export const metadata: Metadata = { title: 'Gift ideas' }

export default function GiftsPage() {
  return <GiftsView />
}
