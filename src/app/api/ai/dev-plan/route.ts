import { NextRequest, NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import { getProjectContext } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/_actions/context-actions'
import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!hasConfiguredLLM()) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }

    const { projectId, issueTitle, issueDescription, issueType, parentTitle } = await req.json()
    if (!projectId || !issueTitle) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const context = await getProjectContext(projectId)

    const systemPrompt = `You are a senior software engineer helping a developer break down a task into a step-by-step implementation plan.

${context ? `## PROJECT CONTEXT
- **Project:** ${context.name} (${context.key})
- **Tech Stack:** ${context.setup?.techStack || 'Not specified'}
- **Vision:** ${context.setup?.vision || 'Not specified'}
${context.setup?.aiInstructions ? `- **Special Instructions:** ${context.setup.aiInstructions}` : ''}` : ''}

You MUST respond with a valid JSON object (no markdown code fences) with this exact structure:
{
  "summary": "Brief 1-2 sentence summary of what needs to be done",
  "estimatedTime": "Estimated time (e.g., '2-4 hours', '1 day')",
  "acceptanceCriteria": ["Criterion 1", "Criterion 2"],
  "steps": [
    {
      "step": 1,
      "title": "Step title",
      "description": "Detailed description of what to do",
      "category": "architecture|file_changes|database|integration|testing",
      "files": ["src/path/to/file.ts"],
      "commands": ["npm install package"]
    }
  ]
}

Rules:
- Generate 4-8 concrete, actionable steps
- Each step should be small enough to complete in 15-30 minutes
- Include specific file paths based on the tech stack
- Include terminal commands where relevant
- Categories: "architecture", "file_changes", "database", "integration", "testing"
- Acceptance criteria should be verifiable outcomes`

    const userPrompt = `Generate an implementation plan for this ${issueType}:

**Title:** ${issueTitle}
${issueDescription ? `**Description:** ${issueDescription}` : ''}
${parentTitle ? `**Parent Story/Epic:** ${parentTitle}` : ''}

Provide a detailed, actionable step-by-step plan.`

    const response = await generateTextSafe({
      task: 'json',
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.5,
      projectId,
    })

    const plan = JSON.parse(extractJsonFromText(response.text))
    return NextResponse.json({ plan })
  } catch (error) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }
    console.error('[DEV_PLAN_API]', error)
    return NextResponse.json(
      { error: 'Failed to generate implementation plan' },
      { status: 500 }
    )
  }
}
