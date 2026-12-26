import type { Metadata } from 'next'
import { JetBrains_Mono, Newsreader, Schibsted_Grotesk } from 'next/font/google'
import Landing from './_landing/Landing'

const sans = Schibsted_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-sans', display: 'swap' })
const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--font-serif', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono', display: 'swap' })

export const metadata: Metadata = {
  title: 'Closer: from "can you…?" to done',
  description:
    'Closer turns requests from Gmail, Slack and Jira into one brief that quotes the requester, checks your work against it with evidence, and closes the loop: PR, Jira update and a reply in their thread.',
}

export default function Home() {
  return <Landing fontClass={`${sans.variable} ${serif.variable} ${mono.variable}`} />
}
