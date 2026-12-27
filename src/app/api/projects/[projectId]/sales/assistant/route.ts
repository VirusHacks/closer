import { NextResponse } from 'next/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'

export async function POST(
  request: Request,
  { params }: { params: { projectId: string } },
) {
  try {
    await requireProjectAccess(params.projectId)
  } catch (error) {
    if (error instanceof AccessError) {
      const status =
        error.code === 'UNAUTHENTICATED' ? 401 : error.code === 'NOT_FOUND' ? 404 : 403
      return NextResponse.json({ error: error.message }, { status })
    }
    return NextResponse.json({ error: 'Access check failed' }, { status: 500 })
  }

  const apiKey = process.env.TAVUS_API_KEY
  const replicaId = process.env.TAVUS_REPLICA_ID
  const personaId = process.env.TAVUS_PERSONA_ID

  if (!apiKey || !replicaId) {
    return NextResponse.json(
      { error: 'Sales assistant is not configured on this server.' },
      { status: 503 },
    )
  }

  let conversationalContext =
    'You are a helpful AI sales assistant for a CRM platform. You help sales employees understand their performance metrics, customer insights, and provide strategic guidance to improve their sales outcomes.'

  try {
    const body = (await request.json().catch(() => ({}))) as { context?: unknown }
    if (typeof body.context === 'string' && body.context.trim().length > 0) {
      conversationalContext = body.context.slice(0, 12000)
    }
  } catch {
    // Use default context
  }

  const requestBody: Record<string, unknown> = {
    replica_id: replicaId,
    conversation_name: 'Sales AI Assistant',
    conversational_context: conversationalContext,
    custom_greeting:
      "Hello! I'm your AI sales assistant. I'm here to help you understand your performance, provide insights on your customers, and guide you toward better sales outcomes. How can I assist you today?",
    properties: {
      enable_recording: false,
      enable_closed_captions: true,
    },
  }

  if (personaId) {
    requestBody.persona_id = personaId
  }

  try {
    const response = await fetch('https://tavusapi.com/v2/conversations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify(requestBody),
    })

    if (!response.ok) {
      const errorText = await response.text()
      let errorMessage = `Tavus API ${response.status}`
      try {
        const errorData = JSON.parse(errorText) as { message?: string }
        if (errorData.message?.includes('maximum concurrent conversations')) {
          errorMessage = 'Another conversation is active. Please wait a moment and try again.'
        } else if (errorData.message) {
          errorMessage = `Tavus API ${response.status}: ${errorData.message}`
        }
      } catch {
        // leave errorMessage as-is
      }
      return NextResponse.json({ error: errorMessage }, { status: 502 })
    }

    const data = (await response.json()) as { conversation_url?: string }
    if (!data.conversation_url) {
      return NextResponse.json({ error: 'No conversation URL returned' }, { status: 502 })
    }

    return NextResponse.json({ conversationUrl: data.conversation_url })
  } catch {
    return NextResponse.json({ error: 'Failed to reach Tavus service' }, { status: 502 })
  }
}
