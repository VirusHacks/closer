import type { Metadata } from 'next'
import { JetBrains_Mono, Newsreader, Schibsted_Grotesk } from 'next/font/google'
import Landing from './_landing/Landing'

const sans = Schibsted_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' })
const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-serif', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono', display: 'swap' })

export const metadata: Metadata = {
  title: 'Closer: one honest answer to "are we on track?"',
  description:
    'Closer reads your team’s Jira, works out the real odds of the date you promised, and lets AI agents for quality, capacity, cost and commitment agree on one plan for managers, developers, finance and sales.',
}

export default function Home() {
  return <Landing fontClass={`${sans.variable} ${serif.variable} ${mono.variable}`} />
}
