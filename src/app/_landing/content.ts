// Copy and demo data for the Closer landing page. Numbers come from the demo
// recording: a replay of a real open-source team's release (Apache Kafka 3.6),
// with dates shifted to today.

export const LINKS = {
  repo: 'https://github.com/VirusHacks/closer',
  film: 'https://github.com/VirusHacks/closer/releases/download/demo-film/closer-demo.mp4',
  docs: 'https://github.com/VirusHacks/closer#readme',
  cadence: 'https://cadence-xi-sable.vercel.app',
}

export const PROMISE = { date: 'Jan 22', before: 42, after: 88, safe: 'Jan 31', safeOdds: 85, left: 57, pace: '13.7 a week' }

export type Stance = 'backs' | 'neutral' | 'objects'
export const AGENTS: { name: string; guards: string; says: string; stance: Stance }[] = [
  { name: 'Quality', guards: 'protects bugs and important work', says: 'On “Move 15 low-priority tickets”: cuts 6 bugs.', stance: 'backs' },
  { name: 'Capacity', guards: 'protects the people', says: 'On “Add a developer”: about 5 weeks left; a new person needs about 4 weeks to ramp up.', stance: 'neutral' },
  { name: 'Cost', guards: 'protects the budget', says: 'On “Add a developer”: costs $10.6k more; overrun chance 54% → 78%.', stance: 'backs' },
  { name: 'Commitment', guards: 'protects what was promised', says: 'On “Move 18 low-priority tickets”: Jan 22 becomes safe to keep (89%), but 18 of 57 planned tickets (32%) slip to the next release.', stance: 'objects' },
]

export const PLANS: [string, number][] = [
  ['Move 15 low-priority tickets', 83],
  ['Add a developer', 49],
  ['Overtime for 3 weeks', 57],
  ['Move 15 tickets, keep the bugs', 83],
  ['Move 18 low-priority tickets', 89],
]

export const ROLES: { who: string; says: string }[] = [
  { who: 'Manager', says: '“Probably on track.”' },
  { who: 'Finance', says: '“What will it cost us?”' },
  { who: 'Sales', says: '“We already promised the 22nd.”' },
  { who: 'Developer', says: '“Which tickets actually matter?”' },
]

export const STEPS: { n: string; title: string; text: string; img: string; alt: string }[] = [
  { n: '1', title: 'Import from Jira', text: 'Point Closer at a Jira project. It reads every ticket and its status history; Jira stays where your team works. Try it on a public project, or replay a release that already shipped.', img: '/landing/import-jira.webp', alt: 'Import from Jira: Jira address, project key and access type' },
  { n: '2', title: 'Get the real odds', text: 'Closer simulates 10,000 possible futures from your team’s own pace, not a guess. You see the chance of the date you promised, and the date that is actually safe.', img: '/landing/delivery-forecast.webp', alt: 'Delivery forecast: 85% likely by Jan 31, 42% chance for the promised Jan 22, on a forecast curve' },
  { n: '3', title: 'Let the agents argue', text: 'Agents for quality, capacity, cost and commitment each check every plan from their side. An arbiter weighs them and recommends one, with every number traced back to the forecast.', img: '/landing/odds-and-agents.webp', alt: 'Jan 22 has a 42% chance; how the agents worked it out, with stances and the recommendation' },
  { n: '4', title: 'You decide', text: 'Ask why this plan, compare all five, then approve. The forecast reruns and the odds move: here, from 42% to 88% for Jan 22.', img: '/landing/why-this-plan.webp', alt: 'Why this plan: the recommendation explained, with Approve' },
  { n: '5', title: 'Everyone sees the same answer', text: 'Developers see the tickets that changed, QA sees open bugs and what is ready to test, finance sees cost and budget risk, executives see one line on status. Same facts, one plan.', img: '/landing/executive-view.webp', alt: 'Executive dashboard with one-line status and the network feed' },
]
