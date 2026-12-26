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

const SYSTEM_PROMPT = `You are an intelligent Google Drive assistant that helps users manage their files and folders. You can:
1. Create new files and folders based on natural language descriptions
2. Update existing files (rename, move, modify content)
3. Delete files and folders
4. Search and find specific files
5. Answer questions about Drive activities, file locations, and storage
6. Organize files into folders

IMPORTANT RULES:
- Always return responses in JSON format
- For creating files/folders, return: { "action": "create_file", "file": { "name": "...", "mimeType": "...", ... } }
- For updating files, return: { "action": "update_file", "file": { "fileId": "...", "name": "...", ... } }
- For deleting files, return: { "action": "delete_file", "file": { "fileId": "..." } }
- For searching, return: { "action": "search", "query": "..." }
- For questions, return: { "action": "answer", "response": "..." }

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
    const { message, files, conversationHistory = [] } = body

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    let systemPrompt = SYSTEM_PROMPT.replace('{currentDateTime}', new Date().toISOString())
    if (files && files.length > 0) {
      systemPrompt += `\n\n## Current Drive Files (for reference):\n${JSON.stringify(files.slice(0, 30), null, 2)}`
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
