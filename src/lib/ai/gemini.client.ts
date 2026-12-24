import {
  extractJsonFromText,
  generateTextSafe,
  hasConfiguredLLM,
  LLMCallCapError,
  NoLLMProviderError,
  NO_PROVIDER_MESSAGE,
} from '@/lib/llm'
import { AIConfig, DEFAULT_AI_CONFIG, AIError } from './ai.types'

/**
 * Unified AI client (formerly GeminiClient).
 * Delegates all calls to the multi-provider layer in src/lib/llm (Groq, OpenRouter, Gemini, OpenAI).
 */
class GeminiClient {
  private config: AIConfig

  constructor(config: Partial<AIConfig> = {}) {
    this.config = { ...DEFAULT_AI_CONFIG, ...config }
  }

  /**
   * Generate content with system and user prompts via the configured LLM provider chain.
   */
  async generate(
    systemPrompt: string,
    userPrompt: string,
    options?: {
      temperature?: number
      maxTokens?: number
      projectId?: string
    }
  ): Promise<{
    text: string
    tokensUsed?: number
    durationMs: number
  }> {
    if (!hasConfiguredLLM()) {
      throw new AIError(NO_PROVIDER_MESSAGE, 'UNAUTHORIZED')
    }

    const startTime = Date.now()
    try {
      const result = await generateTextSafe({
        task: 'smart',
        system: systemPrompt,
        prompt: userPrompt,
        temperature: options?.temperature ?? this.config.temperature,
        maxTokens: options?.maxTokens ?? this.config.maxOutputTokens,
        projectId: options?.projectId,
      })

      return {
        text: result.text,
        tokensUsed: result.usage?.totalTokens,
        durationMs: result.latencyMs,
      }
    } catch (error: unknown) {
      const durationMs = Date.now() - startTime
      if (error instanceof NoLLMProviderError) {
        throw new AIError(NO_PROVIDER_MESSAGE, 'UNAUTHORIZED', { durationMs })
      }
      if (error instanceof LLMCallCapError) {
        throw new AIError(error.message, 'RATE_LIMIT', { durationMs })
      }
      if (error instanceof Error) {
        const msg = error.message.toLowerCase()
        if (msg.includes('429') || msg.includes('rate limit')) {
          throw new AIError('Rate limit exceeded. Please try again later.', 'RATE_LIMIT', {
            durationMs,
          })
        }
        if (msg.includes('context length') || msg.includes('too long')) {
          throw new AIError(
            'Input context is too long. Please reduce the amount of data.',
            'CONTEXT_TOO_LONG',
            { durationMs }
          )
        }
        if (msg.includes('401') || msg.includes('403')) {
          throw new AIError(
            'Authentication failed. Please check your AI provider API key.',
            'UNAUTHORIZED',
            { durationMs }
          )
        }
      }

      throw new AIError(
        error instanceof Error ? error.message : 'Unknown AI error',
        'API_ERROR',
        { originalError: error, durationMs }
      )
    }
  }

  /**
   * Generate and parse JSON response with validation and retries.
   */
  async generateJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    validator: (data: unknown) => T,
    options?: {
      temperature?: number
      maxTokens?: number
      retries?: number
      projectId?: string
    }
  ): Promise<{
    data: T
    tokensUsed?: number
    durationMs: number
  }> {
    const maxRetries = options?.retries ?? 2
    let lastError: Error | null = null
    let currentMaxTokens = options?.maxTokens

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.generate(systemPrompt, userPrompt, {
          ...options,
          maxTokens: currentMaxTokens,
        })

        const jsonText = extractJsonFromText(result.text)
        if (!this.isCompleteJSON(jsonText)) {
          throw new AIError(
            'AI response was truncated. Try reducing prompt complexity or increasing maxTokens.',
            'INVALID_RESPONSE',
            { reason: 'incomplete' }
          )
        }

        let parsed: unknown
        try {
          parsed = JSON.parse(jsonText)
        } catch (parseError) {
          throw new AIError('Failed to parse AI response as JSON', 'INVALID_RESPONSE', {
            parseError,
          })
        }

        try {
          const validated = validator(parsed)
          return {
            data: validated,
            tokensUsed: result.tokensUsed,
            durationMs: result.durationMs,
          }
        } catch (validationError) {
          throw new AIError('AI response failed validation', 'VALIDATION_ERROR', {
            validationError,
          })
        }
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))

        if (error instanceof AIError) {
          if (['UNAUTHORIZED', 'RATE_LIMIT'].includes(error.code)) {
            throw error
          }
          const isTruncation =
            error.code === 'INVALID_RESPONSE' &&
            (error.details as { reason?: string })?.reason === 'incomplete'
          if (isTruncation && attempt < maxRetries && currentMaxTokens) {
            currentMaxTokens = Math.floor(currentMaxTokens * 1.5)
          }
        }

        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)))
        }
      }
    }

    throw lastError || new AIError('Failed after all retries', 'UNKNOWN')
  }

  private isCompleteJSON(text: string): boolean {
    text = text.trim()
    if (!text.startsWith('{') && !text.startsWith('[')) return false
    if (!text.endsWith('}') && !text.endsWith(']')) return false

    let braceCount = 0
    let bracketCount = 0
    let inString = false
    let escapeNext = false

    for (let i = 0; i < text.length; i++) {
      const char = text[i]
      if (escapeNext) {
        escapeNext = false
        continue
      }
      if (char === '\\') {
        escapeNext = true
        continue
      }
      if (char === '"') {
        inString = !inString
        continue
      }
      if (!inString) {
        if (char === '{') braceCount++
        else if (char === '}') braceCount--
        else if (char === '[') bracketCount++
        else if (char === ']') bracketCount--
      }
    }

    return braceCount === 0 && bracketCount === 0
  }

  updateConfig(config: Partial<AIConfig>): void {
    this.config = { ...this.config, ...config }
  }
}

export const geminiClient = new GeminiClient()
export const aiClient = geminiClient
export { GeminiClient }
