import { type NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const maxDuration = 300

export async function POST(req: NextRequest) {
  const groqKey = process.env.GROQ_API_KEY?.trim()
  const openaiKey = process.env.OPENAI_API_KEY?.trim()

  if (!groqKey && !openaiKey) {
    return NextResponse.json(
      {
        error:
          'Speech-to-text is disabled. Add GROQ_API_KEY (recommended, Whisper) or OPENAI_API_KEY in settings to enable transcription.',
      },
      { status: 503 }
    )
  }

  try {
    const formData = await req.formData()
    const audioFile = formData.get('file') as Blob | null
    const meetingId = formData.get('meetingId') as string | null

    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }
    if (!meetingId) {
      return NextResponse.json({ error: 'No meeting ID provided' }, { status: 400 })
    }

    const fileBuffer = await audioFile.arrayBuffer()
    const file = new File([fileBuffer], 'audio.webm', { type: 'audio/webm' })

    const provider = groqKey ? 'groq' : 'openai'
    const endpoint = groqKey
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions'
    const apiKey = (groqKey || openaiKey)!
    const model = groqKey ? 'whisper-large-v3-turbo' : 'whisper-1'

    const upload = new FormData()
    upload.append('file', file)
    upload.append('model', model)
    upload.append('response_format', 'text')
    upload.append('language', 'en')

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upload,
    })

    if (!response.ok) {
      const detail = await response.text()
      return NextResponse.json(
        { error: `Transcription failed (${provider})`, details: detail.slice(0, 300) },
        { status: response.status }
      )
    }

    const transcription = await response.text()
    return NextResponse.json({ transcription, provider })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: 'Transcription failed', message }, { status: 500 })
  }
}
