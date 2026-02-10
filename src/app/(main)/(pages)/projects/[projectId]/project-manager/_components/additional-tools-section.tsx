'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronUp, Plus, Layers, GitBranch } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  projectId: string
}

export default function AdditionalToolsSection({ projectId }: Props) {
  const [isExpanded, setIsExpanded] = useState(false)

  const additionalTools = [
    {
      name: 'New Task',
      description: 'Create a task or bug',
      icon: Plus,
      href: `/projects/${projectId}/project-manager/issues/new`,
      color: 'green',
    },
    {
      name: 'Backlog',
      description: 'Sprint planning',
      icon: Layers,
      href: `/projects/${projectId}/project-manager/backlog`,
      color: 'orange',
    },
    {
      name: 'Workflow',
      description: 'Status transitions',
      icon: GitBranch,
      href: `/projects/${projectId}/project-manager/settings/workflow`,
      color: 'cyan',
    },
  ]

  return (
    <div className="px-6 pb-2">
      <Button
        variant="ghost"
        className="w-full justify-between text-muted-foreground hover:text-foreground"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span className="text-sm">More Tools</span>
        {isExpanded ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </Button>

      <div
        className={cn(
          'transition-all duration-300 overflow-hidden',
          isExpanded ? 'max-h-96 opacity-100 mt-4' : 'max-h-0 opacity-0'
        )}
      >
        <div className="grid gap-4 md:grid-cols-3">
          {additionalTools.map((tool) => {
            const colorClasses = {
              green: 'bg-green-500/10 group-hover:bg-green-500/20 text-green-500',
              orange: 'bg-orange-500/10 group-hover:bg-orange-500/20 text-orange-500',
              cyan: 'bg-cyan-500/10 group-hover:bg-cyan-500/20 text-cyan-500',
            }

            return (
              <Link
                key={tool.name}
                href={tool.href}
                className="rounded-lg border p-4 hover:border-primary/50 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-lg transition-colors',
                      colorClasses[tool.color as keyof typeof colorClasses]
                    )}
                  >
                    <tool.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-base font-semibold">{tool.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {tool.description}
                    </p>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
