import { NextRequest, NextResponse } from 'next/server'
import { onAuthenticateUser } from '@/actions/auth'
import { CHART_GENERATION_SYSTEM_MESSAGE } from '@/lib/ai/chartGenerationPrompt'
import { parseAIResponse, processDataForChart } from '@/lib/ai/chartGenerator'
import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'

export async function POST(request: NextRequest) {
  try {
    const user = await onAuthenticateUser()
    if (!user.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { userRequest, availableData } = body

    if (!userRequest) {
      return NextResponse.json({ error: 'userRequest is required' }, { status: 400 })
    }

    if (!hasConfiguredLLM()) {
      return NextResponse.json(
        { error: 'AI provider not configured', details: NO_PROVIDER_MESSAGE },
        { status: 503 }
      )
    }

    let dataSummary = '\n## Available Data Sources:\n'
    if (availableData) {
      Object.keys(availableData).forEach((key) => {
        const data = availableData[key]
        if (Array.isArray(data) && data.length > 0) {
          dataSummary += `- ${key}: ${data.length} items. Sample: ${JSON.stringify(data.slice(0, 2))}\n`
        } else if (data && typeof data === 'object') {
          dataSummary += `- ${key}: ${JSON.stringify(data)}\n`
        }
      })
    }

    const result = await generateTextSafe({
      task: 'json',
      system: CHART_GENERATION_SYSTEM_MESSAGE,
      prompt: `${dataSummary}\n\n## User Request:\n${userRequest}\n\nGenerate the chart configuration JSON now:`,
      temperature: 0.3,
      maxTokens: 2048,
    })

    const text = result.text
    const chartConfig = parseAIResponse(text)
    if (!chartConfig) {
      return NextResponse.json(
        { error: 'Failed to parse chart configuration from AI response' },
        { status: 500 }
      )
    }

    let rawData: unknown[] = []
    const dataSourceType = chartConfig.dataSource.type
    if (availableData && availableData[dataSourceType]) {
      rawData = availableData[dataSourceType]
    } else {
      const keys = Object.keys(availableData || {})
      const similarKey = keys.find((k) =>
        k.toLowerCase().includes(dataSourceType.toLowerCase())
      )
      if (similarKey && availableData[similarKey]) {
        rawData = availableData[similarKey]
      }
    }

    const processedData = processDataForChart(rawData, chartConfig)

    let explanation = 'Chart generated successfully'
    try {
      const parsed = JSON.parse(extractJsonFromText(text))
      if (parsed.explanation) explanation = parsed.explanation
    } catch {
      const explanationMatch = text.match(/"explanation"\s*:\s*"([^"]+)"/)
      if (explanationMatch) explanation = explanationMatch[1]
    }

    return NextResponse.json({
      success: true,
      chartConfig,
      data: processedData,
      explanation,
    })
  } catch (error: unknown) {
    if (error instanceof NoLLMProviderError) {
      return NextResponse.json(
        { error: 'AI provider not configured', details: NO_PROVIDER_MESSAGE },
        { status: 503 }
      )
    }
    const details = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: 'Failed to generate chart', details }, { status: 500 })
  }
}
