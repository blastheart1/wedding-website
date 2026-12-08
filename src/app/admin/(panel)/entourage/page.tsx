import type { Metadata } from 'next'
import { EntourageView } from './_components/EntourageView'

export const metadata: Metadata = { title: 'Wedding party' }

export default function EntouragePage() {
  return <EntourageView />
}
