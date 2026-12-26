// Copy and demo data for the Closer landing page: the "Priya" request from the
// demo recording (real test accounts, demo client).

export const LINKS = {
  repo: 'https://github.com/VirusHacks/closer',
  film: 'https://github.com/VirusHacks/closer/releases/download/demo-film/closer-demo.mp4',
  docs: 'https://github.com/VirusHacks/closer#readme',
  editor: 'https://github.com/VirusHacks/closer/blob/main/docs/editor-setup.md',
  cadence: 'https://cadence-xi-sable.vercel.app',
}

/** A message part: plain text, or a quoted fragment that ends up in the brief. */
export type Part = string | { q: string }

export const SOURCES: { app: 'Gmail' | 'Slack' | 'Jira'; from: string; title: string; body: Part[] }[] = [
  {
    app: 'Gmail',
    from: 'Priya Shah',
    title: 'Launch moves to Jan 9 (KAN-1)',
    body: [
      'Our legal review slipped. ',
      { q: 'The countdown on the homepage needs to show the new date' },
      ', and please ',
      { q: 'make the launch date easy to change in one place' },
      '. ',
      { q: 'Can you let me know once it is live?' },
    ],
  },
  {
    app: 'Slack',
    from: 'Priya Shah',
    title: 'Direct message',
    body: ['Quick follow-up on KAN-1: ', { q: 'please make sure the homepage banner says Jan 9 too' }, '.'],
  },
  {
    app: 'Jira',
    from: 'KAN-1 · To Do',
    title: 'Make launch date configurable',
    body: ['The launch date is hard-coded as Jan 2. ', { q: 'Make it configurable in one place and set it to Jan 9' }, '.'],
  },
]

export const CRITERIA: { point: string; quote: string; met: boolean; evidence: string }[] = [
  { point: 'Launch date set in one place, to Jan 9', quote: 'Make it configurable in one place and set it to Jan 9', met: true, evidence: "assert.equal(LAUNCH_DATE.toISOString(), '2027-01-09…')" },
  { point: 'Homepage countdown shows Jan 9', quote: 'The countdown on the homepage needs to show the new date', met: true, evidence: "test: countdown counts down to Jan 9" },
  { point: 'Homepage banner says Jan 9', quote: 'please make sure the homepage banner says Jan 9 too', met: true, evidence: "assert.equal(bannerText(), 'Northwind launches Jan 9…')" },
  { point: 'Launch date easy to change in one place', quote: 'make the launch date easy to change in one place', met: true, evidence: 'The launch date lives in src/config.js' },
  { point: 'Priya told once it is live', quote: 'Can you let me know once it is live?', met: false, evidence: 'Not code: a reply once it ships' },
]

export const STEPS: { n: string; title: string; text: string; img: string; alt: string; w: number; h: number }[] = [
  { n: '1', title: 'Catch', text: 'Every ten minutes, or when you press Catch now, Closer reads Gmail, Slack and the Jira tickets assigned to you. Newsletters, alerts and bots are skipped. Messages about the same work become one item.', img: '/landing/work-merged-request.webp', alt: 'The Work list with one item, Configure launch date to Jan 9, tagged Jira, Gmail and Slack', w: 1168, h: 810 },
  { n: '2', title: 'Brief', text: 'One page: what was asked, by whom, every source linked, and a Done-when list where each point quotes the requester. A point with no quote is dropped.', img: '/landing/brief.webp', alt: 'The brief: requested by Priya Shah, the ask, and Done-when points with her quotes', w: 1152, h: 810 },
  { n: '3', title: 'Build', text: 'Your editor’s AI reads the same brief through Closer’s MCP server, so it starts from what Priya asked, not just the ticket.', img: '/landing/editor-check-table.webp', alt: 'Claude Code in VS Code reporting the work against the brief', w: 640, h: 783 },
  { n: '4', title: 'Check', text: 'Closer reads the real diff and test output. A point is ticked only when the evidence is there. Here, four of five.', img: '/landing/check-results.webp', alt: 'Done-when points ticked, each with the test or code that proves it', w: 1184, h: 738 },
  { n: '5', title: 'Close', text: 'It drafts the pull request, the Jira update and a reply in the requester’s own thread. You read them, edit, and confirm.', img: '/landing/close-drafts.webp', alt: 'Drafts for the pull request, Move Jira to In Review, and the reply to Priya, before sending', w: 1184, h: 762 },
]

export const TOOLS: [string, string][] = [
  ['list_my_work', 'your open briefs'],
  ['get_brief', 'the ask, quoted Done-when points, sources'],
  ['start_work', 'record the branch, create it if needed'],
  ['suggest_tests', 'tests from the Done-when points'],
  ['check_my_work', 'local diff and tests, checked with evidence'],
  ['close_the_loop', 'drafts first; sends only with confirm'],
]
