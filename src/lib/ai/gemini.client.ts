import { GoogleGenerativeAI, GenerativeModel, Content } from '@google/generative-ai'
import { AIConfig, DEFAULT_AI_CONFIG, AIError, AIErrorCode } from './ai.types'

/**
 * Gemini AI Client
 * Handles all communication with the Google Gemini API
 */
class GeminiClient {
  private client: GoogleGenerativeAI | null = null
  private model: GenerativeModel | null = null
  private config: AIConfig

  constructor(config: Partial<AIConfig> = {}) {
    this.config = { ...DEFAULT_AI_CONFIG, ...config }
  }

  /**
   * Initialize the Gemini client with API key
   */
  private initialize(): void {
    if (this.client) return

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new AIError(
        'GEMINI_API_KEY environment variable is not set',
        'UNAUTHORIZED'
      )
    }

    this.client = new GoogleGenerativeAI(apiKey)
    this.model = this.client.getGenerativeModel({
      model: this.config.model,
      generationConfig: {
        temperature: this.config.temperature,
        maxOutputTokens: this.config.maxOutputTokens,
        topP: this.config.topP,
        topK: this.config.topK,
      },
    })
  }

  /**
   * Generate content with system and user prompts
   */
  async generate(
    systemPrompt: string,
    userPrompt: string,
    options?: {
      temperature?: number
      maxTokens?: number
    }
  ): Promise<{
    text: string
    tokensUsed?: number
    durationMs: number
  }> {
    this.initialize()

    if (!this.model) {
      throw new AIError('Model not initialized', 'API_ERROR')
    }

    const startTime = Date.now()

    try {
      // Build the content parts
      const contents: Content[] = [
        {
          role: 'user',
          parts: [
            { text: systemPrompt },
            { text: userPrompt },
          ],
        },
      ]

      // Apply any runtime config overrides
      const generationConfig: Record<string, unknown> = {}
      if (options?.temperature !== undefined) {
        generationConfig.temperature = options.temperature
      }
      if (options?.maxTokens !== undefined) {
        generationConfig.maxOutputTokens = options.maxTokens
      }

      const result = await this.model.generateContent({
        contents,
        generationConfig: Object.keys(generationConfig).length > 0 ? generationConfig : undefined,
      })

      const response = result.response
      const text = response.text()
      const durationMs = Date.now() - startTime

      // Try to get token count if available
      let tokensUsed: number | undefined
      try {
        const tokenCount = await this.model.countTokens(systemPrompt + '\n' + userPrompt)
        tokensUsed = tokenCount.totalTokens
      } catch {
        // Token counting might not be available
      }

      return {
        text,
        tokensUsed,
        durationMs,
      }
    } catch (error: unknown) {
      const durationMs = Date.now() - startTime
      
      // Handle specific error types
      if (error instanceof Error) {
        if (error.message.includes('429') || error.message.includes('rate limit')) {
          throw new AIError(
            'Rate limit exceeded. Please try again later.',
            'RATE_LIMIT',
            { durationMs }
          )
        }
        if (error.message.includes('context length') || error.message.includes('too long')) {
          throw new AIError(
            'Input context is too long. Please reduce the amount of data.',
            'CONTEXT_TOO_LONG',
            { durationMs }
          )
        }
        if (error.message.includes('401') || error.message.includes('403')) {
          throw new AIError(
            'Authentication failed. Please check your API key.',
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
   * Generate and parse JSON response
   */
  async generateJSON<T>(
    systemPrompt: string,
    userPrompt: string,
    validator: (data: unknown) => T,
    options?: {
      temperature?: number
      maxTokens?: number
      retries?: number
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
        // Increase token limit on retry if previous attempt was truncated
        const adjustedOptions = {
          ...options,
          maxTokens: currentMaxTokens,
        }
        
        const result = await this.generate(
          systemPrompt,
          userPrompt,
          adjustedOptions
        )

        // Extract JSON from the response
        const jsonText = this.extractJSON(result.text)
        
        // Validate JSON is complete (check for balanced braces/brackets)
        if (!this.isCompleteJSON(jsonText)) {
          console.error('[GEMINI] Incomplete JSON detected')
          console.error('[GEMINI] Raw response:', result.text)
          console.error('[GEMINI] Extracted JSON:', jsonText)
          
          throw new AIError(
            'AI response was truncated. Try reducing prompt complexity or increasing maxTokens.',
            'INVALID_RESPONSE',
            { rawText: result.text, extractedJSON: jsonText, reason: 'incomplete' }
          )
        }
        
        // Parse the JSON
        let parsed: unknown
        try {
          parsed = JSON.parse(jsonText)
        } catch (parseError) {
          console.error('[GEMINI] Failed to parse JSON')
          console.error('[GEMINI] Raw response:', result.text)
          console.error('[GEMINI] Extracted JSON:', jsonText)
          console.error('[GEMINI] Parse error:', parseError)
          
          throw new AIError(
            'Failed to parse AI response as JSON',
            'INVALID_RESPONSE',
            { rawText: result.text, extractedJSON: jsonText, parseError }
          )
        }

        // Validate with the provided validator (Zod schema)
        try {
          const validated = validator(parsed)
          return {
            data: validated,
            tokensUsed: result.tokensUsed,
            durationMs: result.durationMs,
          }
        } catch (validationError) {
          console.error('[GEMINI] Validation failed')
          console.error('[GEMINI] Parsed data:', JSON.stringify(parsed, null, 2))
          console.error('[GEMINI] Validation error:', validationError)
          
          throw new AIError(
            'AI response failed validation',
            'VALIDATION_ERROR',
            { parsed, validationError }
          )
        }
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error))
        
        // Check if error is due to truncation
        const isTruncationError = error instanceof AIError && 
          error.code === 'INVALID_RESPONSE' &&
          (error.details as { reason?: string })?.reason === 'incomplete'
        
        // Don't retry for certain errors
        if (error instanceof AIError) {
          if (['UNAUTHORIZED', 'RATE_LIMIT'].includes(error.code)) {
            throw error
          }
          
          // For truncation or context errors, increase token limit on retry
          if (isTruncationError || error.code === 'CONTEXT_TOO_LONG') {
            if (attempt < maxRetries) {
              if (isTruncationError && currentMaxTokens) {
                // Increase max tokens by 50% for next attempt
                currentMaxTokens = Math.floor(currentMaxTokens * 1.5)
                console.log(`[GEMINI] Retrying with increased token limit: ${currentMaxTokens}`)
              }
            } else {
              throw error // Out of retries
            }
          }
        }

        // Wait before retrying (exponential backoff)
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)))
        }
      }
    }

    throw lastError || new AIError('Failed after all retries', 'UNKNOWN')
  }

  /**
   * Check if JSON string is complete (balanced braces and not truncated)
   */
  private isCompleteJSON(text: string): boolean {
    text = text.trim()
    
    // Must start with { or [
    if (!text.startsWith('{') && !text.startsWith('[')) {
      return false
    }
    
    // Must end with } or ]
    if (!text.endsWith('}') && !text.endsWith(']')) {
      return false
    }
    
    // Check for balanced braces and brackets
    let braceCount = 0
    let bracketCount = 0
    let inString = false
    let escapeNext = false
    
    for (let i = 0; i < text.length; i++) {
      const char = text[i]
      
      // Handle escape sequences
      if (escapeNext) {
        escapeNext = false
        continue
      }
      
      if (char === '\\') {
        escapeNext = true
        continue
      }
      
      // Track string boundaries
      if (char === '"') {
        inString = !inString
        continue
      }
      
      // Only count braces/brackets outside of strings
      if (!inString) {
        if (char === '{') braceCount++
        else if (char === '}') braceCount--
        else if (char === '[') bracketCount++
        else if (char === ']') bracketCount--
      }
    }
    
    // Both counts should be zero for balanced JSON
    return braceCount === 0 && bracketCount === 0
  }

  /**
   * Extract JSON from a potentially markdown-wrapped response
   */
  private extractJSON(text: string): string {
    // Remove any leading/trailing whitespace
    text = text.trim()
    
    // Try to find JSON in code blocks (with or without language identifier)
    const jsonBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonBlockMatch) {
      return jsonBlockMatch[1].trim()
    }

    // Remove any text before the first { or [
    const firstBrace = text.indexOf('{')
    const firstBracket = text.indexOf('[')
    
    let startPos = -1
    if (firstBrace !== -1 && firstBracket !== -1) {
      startPos = Math.min(firstBrace, firstBracket)
    } else if (firstBrace !== -1) {
      startPos = firstBrace
    } else if (firstBracket !== -1) {
      startPos = firstBracket
    }
    
    if (startPos !== -1) {
      text = text.substring(startPos)
    }
    
    // Remove any text after the last } or ]
    const lastBrace = text.lastIndexOf('}')
    const lastBracket = text.lastIndexOf(']')
    
    let endPos = -1
    if (lastBrace !== -1 && lastBracket !== -1) {
      endPos = Math.max(lastBrace, lastBracket)
    } else if (lastBrace !== -1) {
      endPos = lastBrace
    } else if (lastBracket !== -1) {
      endPos = lastBracket
    }
    
    if (endPos !== -1) {
      text = text.substring(0, endPos + 1)
    }

    // Return cleaned text
    return text.trim()
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<AIConfig>): void {
    this.config = { ...this.config, ...config }
    // Reset model to apply new config
    this.model = null
    this.client = null
  }
}

// Export singleton instance
export const geminiClient = new GeminiClient()

// Export class for custom instances
export { GeminiClient }
