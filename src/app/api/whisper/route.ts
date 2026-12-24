import { NextRequest, NextResponse } from 'next/server'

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
    const audioFile = formData.get('file') as File | null

    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    const endpoint = groqKey
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions'
    const apiKey = (groqKey || openaiKey)!
    const model = groqKey ? 'whisper-large-v3-turbo' : 'whisper-1'

    const upload = new FormData()
    upload.append('file', audioFile)
    upload.append('model', model)

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upload,
    })

    if (!response.ok) {
      return NextResponse.json({ error: 'Transcription failed' }, { status: response.status })
    }

    const data = await response.json()
    return NextResponse.json({ text: data.text })
  } catch (error) {
    console.error('Transcription error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
