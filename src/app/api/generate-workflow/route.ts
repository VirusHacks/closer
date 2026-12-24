import { NextRequest, NextResponse } from 'next/server'
import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'

const NODE_TYPES = {
  'Google Drive': { description: 'Connect with Google Drive to watch for file changes', type: 'Trigger' },
  Trigger: { description: 'A generic event that starts the workflow', type: 'Trigger' },
  Slack: { description: 'Send a notification message to a Slack channel', type: 'Action' },
  Discord: { description: 'Post messages to a Discord server channel', type: 'Action' },
  Notion: { description: 'Create entries or pages directly in Notion', type: 'Action' },
  Email: { description: 'Send an email to a user', type: 'Action' },
  AI: { description: 'Use AI to process, summarize, or transform data', type: 'Action' },
  Condition: { description: 'Boolean operator to branch workflow based on conditions', type: 'Action' },
  Wait: { description: 'Delay the next action step by a specified time', type: 'Action' },
  'Custom Webhook': { description: 'Connect any app that supports webhooks', type: 'Action' },
  'Google Calendar': { description: 'Create a calendar invite or event', type: 'Action' },
}

const SYSTEM_PROMPT = `You are a workflow automation assistant for Commando-AI, a visual automation platform similar to Zapier or n8n.

Your task is to generate workflow automations based on user descriptions in natural language.

## Available Node Types:
${Object.entries(NODE_TYPES).map(([name, info]) => `- **${name}** (${info.type}): ${info.description}`).join('\n')}

## Rules:
1. Every workflow MUST start with exactly ONE trigger node (Google Drive or Trigger)
2. Triggers must be the first node (position x: 100)
3. Actions follow triggers and connect sequentially
4. Position nodes in a readable horizontal flow: each subsequent node should be x + 350 from the previous
5. All nodes should have y: 200 for a clean horizontal layout
6. Generate meaningful titles and descriptions for each node based on the user's intent
7. Create logical edge connections from source to target (flow left to right)

## Output Format:
Return a valid JSON object only (no markdown code blocks) with fields: name, description, nodes, edges, suggestions.`

export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json()

    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 })
    }

    if (!hasConfiguredLLM()) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }

    const result = await generateTextSafe({
      task: 'json',
      system: SYSTEM_PROMPT,
      prompt: `User Request:\n"${prompt}"\n\nGenerate the workflow JSON:`,
      temperature: 0.5,
      maxTokens: 2048,
    })

    const workflow = JSON.parse(extractJsonFromText(result.text))

    if (!workflow.nodes || !Array.isArray(workflow.nodes) || workflow.nodes.length === 0) {
      throw new Error('Invalid workflow: no nodes generated')
    }

    if (!workflow.edges || !Array.isArray(workflow.edges)) {
      workflow.edges = []
    }

    const firstNodeType = workflow.nodes[0]?.type
    const nodeInfo = NODE_TYPES[firstNodeType as keyof typeof NODE_TYPES]
    if (!nodeInfo || nodeInfo.type !== 'Trigger') {
      workflow.nodes.unshift({
        type: 'Trigger',
        title: 'Workflow Trigger',
        description: 'Starts the automation workflow',
        position: { x: 100, y: 200 },
      })
      workflow.nodes.slice(1).forEach((node: { position: { x: number; y: number } }, index: number) => {
        node.position = { x: 100 + (index + 1) * 350, y: 200 }
      })
      workflow.edges = workflow.edges.map((edge: { sourceIndex: number; targetIndex: number }) => ({
        sourceIndex: edge.sourceIndex + 1,
        targetIndex: edge.targetIndex + 1,
      }))
      workflow.edges.unshift({ sourceIndex: 0, targetIndex: 1 })
    }

    workflow.nodes = workflow.nodes.filter(
      (node: { type: string }) => NODE_TYPES[node.type as keyof typeof NODE_TYPES] !== undefined
    )

    return NextResponse.json({
      success: true,
      workflow: {
        name: workflow.name || 'Generated Workflow',
        description: workflow.description || 'AI-generated automation workflow',
        nodes: workflow.nodes,
        edges: workflow.edges,
        suggestions: workflow.suggestions || [],
      },
    })
  } catch (error) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }
    return NextResponse.json(
      {
        error: 'Failed to generate workflow',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
