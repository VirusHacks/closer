'use client'
import React, { useState } from 'react'
import { 
  FileJson, 
  Bell, 
  Zap, 
  Clock, 
  MessageSquare,
  FolderPlus,
  X,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { v4 } from 'uuid'
import { EditorCanvasDefaultCardTypes } from '@/lib/constant'
import { EditorCanvasTypes } from '@/lib/types'

// Pre-built workflow templates
export const workflowTemplates = [
  {
    id: 'morning-briefing',
    name: 'Morning briefing',
    description: 'Every weekday at 8:00, read your unread mail, today\'s meetings and PRs waiting on you, and DM you a short briefing on Slack',
    icon: Clock,
    category: 'Personal',
    nodes: [
      {
        id: 's1',
        type: 'Schedule Trigger',
        position: { x: 100, y: 200 },
        data: {
          title: 'Every weekday at 8:00',
          description: EditorCanvasDefaultCardTypes['Schedule Trigger'].description,
          completed: false,
          current: false,
          metadata: { scheduleConfig: { type: 'weekly', dayOfWeek: ['mon', 'tue', 'wed', 'thu', 'fri'], timeOfDay: '08:00', timezone: 'Asia/Kolkata' } } as Record<string, unknown>,
          type: 'Schedule Trigger',
        },
      },
      {
        id: 's2',
        type: 'Gmail Read',
        position: { x: 420, y: 200 },
        data: {
          title: 'Unread email',
          description: EditorCanvasDefaultCardTypes['Gmail Read'].description,
          completed: false,
          current: false,
          metadata: { gmailReadConfig: { isUnread: true, newerThanDays: 2, maxResults: 15 } } as Record<string, unknown>,
          type: 'Gmail Read',
        },
      },
      {
        id: 's3',
        type: 'Google Calendar',
        position: { x: 740, y: 200 },
        data: {
          title: 'Today\'s meetings',
          description: EditorCanvasDefaultCardTypes['Google Calendar'].description,
          completed: false,
          current: false,
          metadata: { calendarConfig: { action: 'read', readAction: 'today' } } as Record<string, unknown>,
          type: 'Google Calendar',
        },
      },
      {
        id: 's4',
        type: 'GitHub',
        position: { x: 1060, y: 200 },
        data: {
          title: 'PRs waiting on me',
          description: EditorCanvasDefaultCardTypes['GitHub'].description,
          completed: false,
          current: false,
          metadata: { githubConfig: { include: ['review_requests', 'my_prs', 'assigned_issues'] } } as Record<string, unknown>,
          type: 'GitHub',
        },
      },
      {
        id: 's5',
        type: 'AI',
        position: { x: 1380, y: 200 },
        data: {
          title: 'Write my briefing',
          description: EditorCanvasDefaultCardTypes['AI'].description,
          completed: false,
          current: false,
          metadata: { aiConfig: { model: 'auto-smart', temperature: 0.3, maxTokens: 1500, outputFormat: 'text', systemPrompt: '', prompt: "You are my morning chief of staff. From the data below (my unread email, today's calendar and my GitHub), write a short briefing for Slack. Start with one line: the single most important thing today. Then '- ' bullets under Meetings, Email that needs a reply, and Code waiting on me. Skip newsletters and notifications. Use real names, subjects and times from the data only. Under 150 words.\n\n{{gathered}}" } } as Record<string, unknown>,
          type: 'AI',
        },
      },
      {
        id: 's6',
        type: 'Slack',
        position: { x: 1700, y: 200 },
        data: {
          title: 'DM me on Slack',
          description: EditorCanvasDefaultCardTypes['Slack'].description,
          completed: false,
          current: false,
          metadata: { slackConfig: { message: '{{previousOutput}}', useVariables: true } } as Record<string, unknown>,
          type: 'Slack',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 's1', target: 's2' },
      { id: 'e2', source: 's2', target: 's3' },
      { id: 'e3', source: 's3', target: 's4' },
      { id: 'e4', source: 's4', target: 's5' },
      { id: 'e5', source: 's5', target: 's6' },
    ],
  },
  {
    id: 'drive-discord',
    name: 'Google Drive to Discord',
    description: 'Send Discord notification when files change in Google Drive',
    icon: FolderPlus,
    category: 'Notifications',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 200 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'Discord',
        position: { x: 400, y: 200 },
        data: {
          title: 'Discord',
          description: EditorCanvasDefaultCardTypes['Discord'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Discord',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
    ],
  },
  {
    id: 'drive-slack',
    name: 'Google Drive to Slack',
    description: 'Post Slack message when Google Drive files are updated',
    icon: MessageSquare,
    category: 'Notifications',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 200 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'Slack',
        position: { x: 400, y: 200 },
        data: {
          title: 'Slack',
          description: EditorCanvasDefaultCardTypes['Slack'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Slack',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
    ],
  },
  {
    id: 'drive-notion',
    name: 'Google Drive to Notion',
    description: 'Create Notion entry when Google Drive files change',
    icon: FileJson,
    category: 'Productivity',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 200 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'Notion',
        position: { x: 400, y: 200 },
        data: {
          title: 'Notion',
          description: EditorCanvasDefaultCardTypes['Notion'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Notion',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
    ],
  },
  {
    id: 'drive-multi-notify',
    name: 'Multi-Channel Notification',
    description: 'Notify both Slack and Discord when Drive files change',
    icon: Bell,
    category: 'Notifications',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 250 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'Slack',
        position: { x: 400, y: 150 },
        data: {
          title: 'Slack',
          description: EditorCanvasDefaultCardTypes['Slack'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Slack',
        },
      },
      {
        id: 'action-2',
        type: 'Discord',
        position: { x: 400, y: 350 },
        data: {
          title: 'Discord',
          description: EditorCanvasDefaultCardTypes['Discord'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Discord',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
      { id: 'e2', source: 'trigger-1', target: 'action-2' },
    ],
  },
  {
    id: 'drive-delayed-notify',
    name: 'Delayed Notification',
    description: 'Wait before sending notification after file changes',
    icon: Clock,
    category: 'Automation',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 200 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'Wait',
        position: { x: 350, y: 200 },
        data: {
          title: 'Wait',
          description: EditorCanvasDefaultCardTypes['Wait'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Wait',
        },
      },
      {
        id: 'action-2',
        type: 'Discord',
        position: { x: 600, y: 200 },
        data: {
          title: 'Discord',
          description: EditorCanvasDefaultCardTypes['Discord'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Discord',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
      { id: 'e2', source: 'action-1', target: 'action-2' },
    ],
  },
  {
    id: 'ai-workflow',
    name: 'AI-Powered Workflow',
    description: 'Use AI to process file changes before notifying',
    icon: Zap,
    category: 'Automation',
    nodes: [
      {
        id: 'trigger-1',
        type: 'Google Drive',
        position: { x: 100, y: 200 },
        data: {
          title: 'Google Drive',
          description: EditorCanvasDefaultCardTypes['Google Drive'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Google Drive',
        },
      },
      {
        id: 'action-1',
        type: 'AI',
        position: { x: 350, y: 200 },
        data: {
          title: 'AI',
          description: EditorCanvasDefaultCardTypes['AI'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'AI',
        },
      },
      {
        id: 'action-2',
        type: 'Slack',
        position: { x: 600, y: 200 },
        data: {
          title: 'Slack',
          description: EditorCanvasDefaultCardTypes['Slack'].description,
          completed: false,
          current: false,
          metadata: {},
          type: 'Slack',
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger-1', target: 'action-1' },
      { id: 'e2', source: 'action-1', target: 'action-2' },
    ],
  },
]

type WorkflowTemplate = typeof workflowTemplates[0]

type Props = {
  onApplyTemplate: (template: WorkflowTemplate) => void
}

const WorkflowTemplates = ({ onApplyTemplate }: Props) => {
  const [open, setOpen] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const categories = Array.from(new Set(workflowTemplates.map(t => t.category)))
  
  const filteredTemplates = selectedCategory
    ? workflowTemplates.filter(t => t.category === selectedCategory)
    : workflowTemplates

  const handleApply = (template: WorkflowTemplate) => {
    // Generate new unique IDs for nodes and edges
    const idMap: Record<string, string> = {}
    const newNodes = template.nodes.map(node => {
      const newId = v4()
      idMap[node.id] = newId
      return { ...node, id: newId }
    })
    
    const newEdges = template.edges.map(edge => ({
      ...edge,
      id: v4(),
      source: idMap[edge.source],
      target: idMap[edge.target],
    }))

    onApplyTemplate({
      ...template,
      nodes: newNodes,
      edges: newEdges,
    })
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          size="sm"
          className="gap-2"
        >
          <Plus className="h-4 w-4" />
          Templates
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] max-w-3xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>Workflow Templates</DialogTitle>
          <DialogDescription>
            Choose a pre-built template to get started quickly
          </DialogDescription>
        </DialogHeader>
        
        {/* Category filters */}
        <div className="flex flex-wrap gap-2 py-2">
          <Badge
            variant={selectedCategory === null ? 'default' : 'outline'}
            className="cursor-pointer"
            onClick={() => setSelectedCategory(null)}
          >
            All
          </Badge>
          {categories.map(category => (
            <Badge
              key={category}
              variant={selectedCategory === category ? 'default' : 'outline'}
              className="cursor-pointer"
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </Badge>
          ))}
        </div>

        {/* Templates grid */}
        <div className="grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto pr-2">
          {filteredTemplates.map(template => {
            const Icon = template.icon
            return (
              <Card
                key={template.id}
                className="cursor-pointer transition-all hover:shadow-md"
                onClick={() => handleApply(template)}
              >
                <CardHeader className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-neutral-100 p-2 dark:bg-neutral-800">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <CardTitle className="text-sm font-medium">
                        {template.name}
                      </CardTitle>
                      <CardDescription className="mt-1 text-xs">
                        {template.description}
                      </CardDescription>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge variant="secondary" className="text-xs">
                          {template.nodes.length} nodes
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {template.category}
                        </Badge>
                      </div>
                    </div>
                  </div>
                </CardHeader>
              </Card>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default WorkflowTemplates
