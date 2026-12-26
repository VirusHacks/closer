import { type NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import {
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'

export async function POST(req: NextRequest) {
  if (!hasConfiguredLLM()) {
    return NextResponse.json(
      { error: NO_PROVIDER_MESSAGE, code: 'NO_LLM_PROVIDER' },
      { status: 503 }
    )
  }

  try {
    const { query, meetingId: meetingIdInput } = await req.json()
    const meetingId = meetingIdInput || 'default-meeting'

    if (!query || typeof query !== 'string') {
      return NextResponse.json({ error: 'No query provided' }, { status: 400 })
    }

    const transcriptionsDir = path.join(process.cwd(), 'transcriptions')
    const safeMeetingId = path.basename(String(meetingId))
    const filePath = path.join(transcriptionsDir, `${safeMeetingId}.txt`)

    let context = ''
    if (fs.existsSync(filePath)) {
      context = fs.readFileSync(filePath, 'utf-8')
    }

    const result = await generateTextSafe({
      task: 'fast',
      system:
        'You are a professional and business-oriented AI assistant that provides insightful, clear, and concise answers based on the context of a business meeting transcription. Your tone is formal yet engaging, ensuring that responses are relevant, structured, and to the point. You analyze the meeting content to summarize key points, extract actionable insights, and provide valuable suggestions. Avoid unnecessary details, maintain neutrality, and ensure clarity in responses. Give me 3 suggestions in point format in a separate section.',
      prompt: `Here is the context of the meeting:\n\n${context}\n\nBased on this conversation, please answer the following question:\n${query}`,
      temperature: 0.7,
      maxTokens: 500,
    })

    if (!result.text) {
      throw new Error('No answer received from AI provider')
    }

    return NextResponse.json({ answer: result.text, provider: result.provider })
  } catch (error: unknown) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json(
        { error: NO_PROVIDER_MESSAGE, code: 'NO_LLM_PROVIDER' },
        { status: 503 }
      )
    }
    const message = error instanceof Error ? error.message : 'An error occurred during your request.'
    return NextResponse.json(
      { error: 'An error occurred during your request.', message },
      { status: 500 }
    )
  }
}

export const maxDuration = 60
export const dynamic = 'force-dynamic'
