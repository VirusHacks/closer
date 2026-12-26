import { NextRequest, NextResponse } from 'next/server'
import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'
import { generatorSystemPrompt, normalizeDraft } from '@/lib/workflow/generate'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Describe an automation in plain words; get back a runnable workflow (steps with their settings). */
export async function POST(request: NextRequest) {
  try {
    const { prompt, timeZone } = (await request.json()) as { prompt?: string; timeZone?: string }
    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 })
    }
    if (!hasConfiguredLLM()) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }

    const result = await generateTextSafe({
      task: 'json',
      system: generatorSystemPrompt(),
      prompt: `Today is ${new Date().toDateString()}.\nRequest: "${prompt}"\n\nReturn the workflow JSON.`,
      temperature: 0.3,
      maxTokens: 2500,
      timeoutMs: 45000, // a whole workflow is a long answer; reasoning models need the time
    })

    const workflow = normalizeDraft(JSON.parse(extractJsonFromText(result.text)), { timeZone })
    if (workflow.nodes.length < 2) throw new Error('The description did not produce any steps')

    return NextResponse.json({ success: true, workflow })
  } catch (error) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json({ error: NO_PROVIDER_MESSAGE }, { status: 503 })
    }
    return NextResponse.json(
      { error: 'Failed to generate workflow', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
