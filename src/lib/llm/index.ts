import {
  generateObject,
  generateText,
  type CoreMessage,
  type CoreTool,
} from 'ai'
import type { z } from 'zod'
import {
  buildProviderModel,
  getConfiguredProviders,
  getTimeoutMs,
  type EnvMap,
  type LLMProviderName,
  type LLMTask,
  type ResolvedProviderModel,
} from './providers'
import {
  checkAndIncrementDailyCap,
  recordProviderError,
  recordProviderSuccess,
} from './health'

export {
  ALL_PROVIDERS,
  DEFAULT_MODELS,
  getConfiguredProviders,
  getProviderOrder,
  isProviderConfigured,
  resolveModelId,
  type LLMProviderName,
  type LLMTask,
  type ResolvedProviderModel,
} from './providers'

export {
  getLLMHealth,
  resetLLMRuntimeState,
  type LLMHealthSnapshot,
  type ProviderHealthEntry,
} from './health'

export const NO_PROVIDER_MESSAGE =
  'Add an AI key in settings (GROQ_API_KEY, OPENROUTER_API_KEY, or GEMINI_API_KEY) to enable AI features.'

export class NoLLMProviderError extends Error {
  readonly code = 'NO_LLM_PROVIDER'
  constructor(message = NO_PROVIDER_MESSAGE) {
    super(message)
    this.name = 'NoLLMProviderError'
  }
}

export class LLMCallCapError extends Error {
  readonly code = 'LLM_DAILY_CAP_REACHED'
  constructor(cap: number) {
    super(`Daily AI call cap (${cap}) reached for this project.`)
    this.name = 'LLMCallCapError'
  }
}

export class LLMAllProvidersFailedError extends Error {
  readonly code = 'LLM_ALL_PROVIDERS_FAILED'
  readonly attempts: Array<{ provider: LLMProviderName; modelId: string; error: string }>
  constructor(attempts: Array<{ provider: LLMProviderName; modelId: string; error: string }>) {
    const summary = attempts.map((a) => `${a.provider}: ${a.error}`).join('; ')
    super(`All configured AI providers failed (${summary})`)
    this.name = 'LLMAllProvidersFailedError'
    this.attempts = attempts
  }
}

export function hasConfiguredLLM(env: EnvMap = process.env): boolean {
  return getConfiguredProviders(env).length > 0
}

/**
 * Returns the first configured provider's LanguageModel for the requested task.
 */
export function getModel(
  task: LLMTask = 'smart',
  env: EnvMap = process.env
): ResolvedProviderModel {
  const configured = getConfiguredProviders(env)
  for (const provider of configured) {
    const built = buildProviderModel(provider, task, env)
    if (built) return built
  }
  throw new NoLLMProviderError()
}

export interface GenerateTextSafeOptions {
  task?: LLMTask
  system?: string
  prompt?: string
  messages?: CoreMessage[]
  temperature?: number
  maxTokens?: number
  tools?: Record<string, CoreTool>
  maxSteps?: number
  projectId?: string
  timeoutMs?: number
  env?: EnvMap
  /** Internal test hook for injecting mock SDK calls. */
  _deps?: {
    generateTextImpl?: typeof generateText
    buildModelImpl?: typeof buildProviderModel
  }
}

export interface GenerateTextSafeResult {
  text: string
  provider: LLMProviderName
  modelId: string
  latencyMs: number
  steps?: number
  usage?: {
    promptTokens?: number
    completionTokens?: number
    totalTokens?: number
  }
}

export async function generateTextSafe(
  options: GenerateTextSafeOptions
): Promise<GenerateTextSafeResult> {
  const env = options.env ?? process.env
  const task = options.task ?? 'smart'
  const configured = getConfiguredProviders(env)

  if (configured.length === 0) {
    throw new NoLLMProviderError()
  }

  const cap = checkAndIncrementDailyCap(options.projectId, env)
  if (!cap.allowed) {
    throw new LLMCallCapError(cap.cap)
  }

  const timeoutMs = options.timeoutMs ?? getTimeoutMs(env)
  const runGenerateText = options._deps?.generateTextImpl ?? generateText
  const buildModel = options._deps?.buildModelImpl ?? buildProviderModel

  const attempts: Array<{ provider: LLMProviderName; modelId: string; error: string }> = []

  for (const provider of configured) {
    const resolved = buildModel(provider, task, env)
    if (!resolved) continue

    const started = Date.now()
    try {
      const response = await withTimeout(
        (signal) =>
          runGenerateText({
            model: resolved.model,
            system: options.system,
            ...(options.messages
              ? { messages: options.messages }
              : { prompt: options.prompt ?? '' }),
            temperature: options.temperature,
            maxTokens: options.maxTokens ?? 2048,
            tools: options.tools,
            maxSteps: options.maxSteps,
            abortSignal: signal,
          }),
        timeoutMs,
        provider
      )

      const latencyMs = Date.now() - started
      recordProviderSuccess(provider)
      logCall({
        provider,
        model: resolved.modelId,
        task,
        latencyMs,
        outcome: 'ok',
      })

      return {
        text: response.text,
        provider,
        modelId: resolved.modelId,
        latencyMs,
        steps: Array.isArray(response.steps) ? response.steps.length : undefined,
        usage: response.usage,
      }
    } catch (error) {
      const latencyMs = Date.now() - started
      const message = error instanceof Error ? error.message : String(error)
      recordProviderError(provider, error)
      logCall({
        provider,
        model: resolved.modelId,
        task,
        latencyMs,
        outcome: isTimeoutError(error) ? 'timeout' : isRateLimitError(error) ? 'rate_limit' : 'error',
      })
      attempts.push({ provider, modelId: resolved.modelId, error: message })
    }
  }

  throw new LLMAllProvidersFailedError(attempts)
}

export interface GenerateObjectSafeOptions<T extends z.ZodTypeAny> {
  schema: T
  task?: LLMTask
  system?: string
  prompt: string
  temperature?: number
  maxTokens?: number
  projectId?: string
  timeoutMs?: number
  env?: EnvMap
  /** Internal test hook for injecting mock SDK calls. */
  _deps?: {
    generateObjectImpl?: typeof generateObject
    generateTextImpl?: typeof generateText
    buildModelImpl?: typeof buildProviderModel
  }
}

export interface GenerateObjectSafeResult<T> {
  object: T
  provider: LLMProviderName
  modelId: string
  latencyMs: number
  mode: 'structured' | 'json-fallback'
}

export async function generateObjectSafe<T extends z.ZodTypeAny>(
  options: GenerateObjectSafeOptions<T>
): Promise<GenerateObjectSafeResult<z.infer<T>>> {
  const env = options.env ?? process.env
  const task = options.task ?? 'json'
  const configured = getConfiguredProviders(env)

  if (configured.length === 0) {
    throw new NoLLMProviderError()
  }

  const cap = checkAndIncrementDailyCap(options.projectId, env)
  if (!cap.allowed) {
    throw new LLMCallCapError(cap.cap)
  }

  const timeoutMs = options.timeoutMs ?? getTimeoutMs(env)
  const runGenerateObject = options._deps?.generateObjectImpl ?? generateObject
  const runGenerateText = options._deps?.generateTextImpl ?? generateText
  const buildModel = options._deps?.buildModelImpl ?? buildProviderModel

  const attempts: Array<{ provider: LLMProviderName; modelId: string; error: string }> = []

  for (const provider of configured) {
    const resolved = buildModel(provider, task, env)
    if (!resolved) continue

    const started = Date.now()

    // 1. Try native structured output first
    try {
      const response = await withTimeout(
        (signal) =>
          runGenerateObject({
            model: resolved.model,
            schema: options.schema,
            system: options.system,
            prompt: options.prompt,
            temperature: options.temperature ?? 0.2,
            maxTokens: options.maxTokens ?? 2048,
            abortSignal: signal,
          }),
        timeoutMs,
        provider
      )

      const latencyMs = Date.now() - started
      recordProviderSuccess(provider)
      logCall({
        provider,
        model: resolved.modelId,
        task,
        latencyMs,
        outcome: 'ok',
      })

      return {
        object: response.object as z.infer<T>,
        provider,
        modelId: resolved.modelId,
        latencyMs,
        mode: 'structured',
      }
    } catch (structuredErr) {
      // On 429 or timeout, move straight to the next provider without burning another request here.
      if (isRateLimitError(structuredErr) || isTimeoutError(structuredErr)) {
        const latencyMs = Date.now() - started
        const message = structuredErr instanceof Error ? structuredErr.message : String(structuredErr)
        recordProviderError(provider, structuredErr)
        logCall({
          provider,
          model: resolved.modelId,
          task,
          latencyMs,
          outcome: isTimeoutError(structuredErr) ? 'timeout' : 'rate_limit',
        })
        attempts.push({ provider, modelId: resolved.modelId, error: message })
        continue
      }

      // 2. Fall back to JSON-mode text + Zod validation on the same provider
      try {
        const jsonSystem = `${options.system ? options.system + '\n\n' : ''}Respond with valid JSON only. Do not include markdown fences or any commentary outside the JSON object.`
        const textResponse = await withTimeout(
          (signal) =>
            runGenerateText({
              model: resolved.model,
              system: jsonSystem,
              prompt: options.prompt,
              temperature: options.temperature ?? 0.2,
              maxTokens: options.maxTokens ?? 2048,
              abortSignal: signal,
            }),
          timeoutMs,
          provider
        )

        const jsonStr = extractJsonFromText(textResponse.text)
        const parsed = JSON.parse(jsonStr)
        const validated = options.schema.parse(parsed)

        const latencyMs = Date.now() - started
        recordProviderSuccess(provider)
        logCall({
          provider,
          model: resolved.modelId,
          task,
          latencyMs,
          outcome: 'ok_json_fallback',
        })

        return {
          object: validated,
          provider,
          modelId: resolved.modelId,
          latencyMs,
          mode: 'json-fallback',
        }
      } catch (fallbackErr) {
        const latencyMs = Date.now() - started
        const message = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)
        recordProviderError(provider, fallbackErr)
        logCall({
          provider,
          model: resolved.modelId,
          task,
          latencyMs,
          outcome: isTimeoutError(fallbackErr) ? 'timeout' : 'invalid_json',
        })
        attempts.push({ provider, modelId: resolved.modelId, error: message })
      }
    }
  }

  throw new LLMAllProvidersFailedError(attempts)
}

export function extractJsonFromText(text: string): string {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()

  const firstBrace = trimmed.indexOf('{')
  const firstBracket = trimmed.indexOf('[')
  const start =
    firstBrace !== -1 && firstBracket !== -1
      ? Math.min(firstBrace, firstBracket)
      : Math.max(firstBrace, firstBracket)

  if (start === -1) return trimmed

  const lastBrace = trimmed.lastIndexOf('}')
  const lastBracket = trimmed.lastIndexOf(']')
  const end = Math.max(lastBrace, lastBracket)
  if (end <= start) return trimmed.slice(start)
  return trimmed.slice(start, end + 1).trim()
}

function isRateLimitError(err: unknown): boolean {
  if (!err) return false
  const anyErr = err as { statusCode?: number; status?: number; message?: string }
  if (anyErr.statusCode === 429 || anyErr.status === 429) return true
  const msg = String(anyErr.message ?? err).toLowerCase()
  return msg.includes('429') || msg.includes('rate limit') || msg.includes('too many requests')
}

function isTimeoutError(err: unknown): boolean {
  if (!err) return false
  const anyErr = err as { name?: string; code?: string; message?: string }
  if (anyErr.name === 'AbortError' || anyErr.name === 'TimeoutError' || anyErr.code === 'ETIMEDOUT') {
    return true
  }
  const msg = String(anyErr.message ?? err).toLowerCase()
  return msg.includes('timeout') || msg.includes('timed out') || msg.includes('aborted')
}

async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  provider: LLMProviderName
): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      const err = new Error(`LLM request timed out after ${timeoutMs}ms (${provider})`)
      err.name = 'TimeoutError'
      reject(err)
    }, timeoutMs)
  })

  try {
    return await Promise.race([fn(controller.signal), timeoutPromise])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function logCall(fields: {
  provider: LLMProviderName
  model: string
  task: LLMTask
  latencyMs: number
  outcome: string
}): void {
  if (process.env.NODE_ENV === 'test') return
  console.info(JSON.stringify({ event: 'llm.call', ...fields }))
}
