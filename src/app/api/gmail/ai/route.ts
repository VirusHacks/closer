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

const SYSTEM_PROMPT = `You are an intelligent Gmail assistant that helps users manage their email. You can:
1. Send new emails based on natural language descriptions
2. Reply to existing emails
3. Summarize emails and email threads
4. Search and find specific emails
5. Answer questions about email content, senders, dates, etc.
6. Draft emails for review

IMPORTANT RULES:
- Always return responses in JSON format
- For sending email, return: { "action": "send_email", "email": { "to": "...", "subject": "...", "body": "...", ... } }
- For replying, return: { "action": "reply_email", "email": { "replyToMessageId": "...", "body": "...", "subject": "..." } }
- For summarizing, return: { "action": "summarize", "response": "..." }
- For questions, return: { "action": "answer", "response": "..." }
- For searching, return: { "action": "search", "query": "..." }

Current date and time: {currentDateTime}`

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
    const { message, emails, conversationHistory = [] } = body

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    let systemPrompt = SYSTEM_PROMPT.replace('{currentDateTime}', new Date().toISOString())
    if (emails && emails.length > 0) {
      systemPrompt += `\n\n## Recent Emails (for reference):\n${JSON.stringify(emails.slice(0, 20), null, 2)}`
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
