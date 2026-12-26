import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { JiraImportForm } from './_components/jira-import-form'

export const metadata = { title: 'Import from Jira · Commando' }

export default function ImportJiraPage() {
  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-[10] flex items-center gap-3 border-b bg-background/50 p-6 backdrop-blur-lg">
        <Link
          href="/projects"
          aria-label="Back to projects"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Import from Jira</h1>
          <p className="text-sm text-muted-foreground">Nothing to migrate: keep working in Jira, forecast and plan in Commando.</p>
        </div>
      </div>
      <div className="p-6">
        <JiraImportForm />
      </div>
    </div>
  )
}
