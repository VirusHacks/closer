import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { JiraImportForm } from './_components/jira-import-form'

export const metadata = { title: 'Connect Jira · Closer' }

export default function ImportJiraPage() {
  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-[10] flex items-center gap-3 border-b bg-background/50 p-6 backdrop-blur-lg">
        <Link
          href="/connections"
          aria-label="Back to connections"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Connect Jira</h1>
          <p className="text-sm text-muted-foreground">Keep working in Jira. Closer reads your tickets, and moves them along when work is sent.</p>
        </div>
      </div>
      <div className="p-6">
        <JiraImportForm />
      </div>
    </div>
  )
}
