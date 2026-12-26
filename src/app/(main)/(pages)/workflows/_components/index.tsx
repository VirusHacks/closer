import React from 'react'
import Workflow from './workflow'
import { onGetWorkflows } from '../_actions/workflow-connections'
import MoreCredits from './more-creadits'
import { describeSchedule, scheduleOf } from '@/lib/workflow/run'

const STEP_LABEL: Record<string, string> = { 'Schedule Trigger': 'Schedule', Trigger: 'Start', 'Gmail Read': 'Read Gmail', 'Gmail Send': 'Send Gmail', 'Google Calendar': 'Calendar' }

/** Step names in run order (inputs before outputs). */
function orderedSteps(nodesJson: string | null, edgesJson: string | null): { types: string[]; nodes: any[] } {
  try {
    const nodes: any[] = JSON.parse(nodesJson || '[]')
    const edges: any[] = JSON.parse(edgesJson || '[]')
    const indeg = new Map(nodes.map((n) => [n.id, 0]))
    edges.forEach((e) => indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1))
    const queue = nodes.filter((n) => !indeg.get(n.id))
    const out: any[] = []
    while (queue.length) {
      const n = queue.shift()
      out.push(n)
      for (const e of edges.filter((x) => x.source === n.id)) {
        const d = (indeg.get(e.target) ?? 1) - 1
        indeg.set(e.target, d)
        const t = nodes.find((x) => x.id === e.target)
        if (d === 0 && t) queue.push(t)
      }
    }
    return { types: out.map((n) => STEP_LABEL[n.type] ?? n.type), nodes }
  } catch {
    return { types: [], nodes: [] }
  }
}

type Props = {}

const Workflows = async (props: Props) => {
  const workflows = await onGetWorkflows()
  return (
    <div className="relative flex flex-col gap-4">
      <section className="flex flex-col m-2">
        <MoreCredits />
        {workflows?.length ? (
          workflows.map((flow) => {
            const { types, nodes } = orderedSteps(flow.nodes, flow.edges)
            const schedule = scheduleOf(nodes)
            return (
              <Workflow
                key={flow.id}
                id={flow.id}
                name={flow.name}
                description={flow.description}
                publish={flow.publish}
                steps={types}
                schedule={schedule ? describeSchedule(schedule) : null}
                lastRunAt={flow.lastRunAt ? flow.lastRunAt.toISOString() : null}
                totalRuns={flow.totalRuns}
              />
            )
          })
        ) : (
          <div className="mt-28 flex text-muted-foreground items-center justify-center">
            No Workflows
          </div>
        )}
      </section>
    </div>
  )
}

export default Workflows
