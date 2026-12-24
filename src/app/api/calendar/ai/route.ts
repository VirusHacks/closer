import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'

export const dynamic = 'force-dynamic'

const SYSTEM_PROMPT = `You are an intelligent calendar assistant that helps users manage their Google Calendar. You can:
1. Read and understand calendar events
2. Create new events based on natural language descriptions
3. Answer questions about calendar availability, upcoming events, and scheduling
4. Help users find free time slots
5. Suggest optimal meeting times

When the user wants to create an event, extract the following information:
- summary (title of the event) - REQUIRED
- startDateTime (ISO 8601 format with timezone) - REQUIRED
- endDateTime (ISO 8601 format with timezone) - REQUIRED
- description (optional)
- location (optional)
- attendees (array of email addresses, optional)

IMPORTANT RULES: 
- Always return responses in JSON format
- For event creation, return: { "action": "create_event", "event": { "summary": "...", "startDateTime": "ISO8601", "endDateTime": "ISO8601", ... } }
- For questions, return: { "action": "answer", "response": "..." }
- For reading events, return: { "action": "read_events", "query": "..." }
- Use current date/time context when parsing relative dates (e.g., "tomorrow", "next week", "next Monday")
- Default event duration is 1 hour if not specified
- If only a date is given without time, assume 9:00 AM start time
- If only start time is given, assume duration is 1 hour
- Always use ISO 8601 format: YYYY-MM-DDTHH:mm:ss.sssZ

Current date and time: {currentDateTime}
Current timezone: {timezone}`

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!hasConfiguredLLM()) {
      return NextResponse.json(
        { error: NO_PROVIDER_MESSAGE, action: 'answer', response: NO_PROVIDER_MESSAGE },
        { status: 503 }
      )
    }

    const body = await request.json()
    const { message, events, conversationHistory = [] } = body

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    const now = new Date()
    const currentDateTime = now.toISOString()
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    let systemPrompt = SYSTEM_PROMPT
      .replace('{currentDateTime}', currentDateTime)
      .replace('{timezone}', timezone)

    if (events && events.length > 0) {
      systemPrompt += `\n\n## Current Calendar Events (for reference):\n${JSON.stringify(events.slice(0, 20), null, 2)}`
    }

    const messages = [
      ...(conversationHistory as ChatMessage[]).slice(-5).map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.content,
      })),
      { role: 'user' as const, content: message },
    ]

    const result = await generateTextSafe({
      task: 'json',
      system: systemPrompt,
      messages,
      temperature: 0.5,
      maxTokens: 2048,
    })

    let aiResponse: Record<string, unknown>
    try {
      aiResponse = JSON.parse(extractJsonFromText(result.text))
    } catch {
      aiResponse = { action: 'answer', response: result.text }
    }

    return NextResponse.json({ success: true, ...aiResponse })
  } catch (error: unknown) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json(
        { error: NO_PROVIDER_MESSAGE, action: 'answer', response: NO_PROVIDER_MESSAGE },
        { status: 503 }
      )
    }
    const msg = error instanceof Error ? error.message : 'Failed to process AI request'
    return NextResponse.json(
      {
        error: msg,
        action: 'error',
        response: "I'm sorry, I encountered an error. Please try again.",
      },
      { status: 500 }
    )
  }
}
