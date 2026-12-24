import { createGroq } from '@ai-sdk/groq'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModelV1 } from 'ai'

export type LLMProviderName = 'groq' | 'openrouter' | 'gemini' | 'openai'
export type LLMTask = 'fast' | 'smart' | 'json'

export const ALL_PROVIDERS: readonly LLMProviderName[] = [
  'groq',
  'openrouter',
  'gemini',
  'openai',
] as const

export const DEFAULT_MODELS: Record<LLMProviderName, Record<LLMTask, string>> = {
  groq: {
    fast: 'llama-3.1-8b-instant',
    smart: 'llama-3.3-70b-versatile',
    json: 'llama-3.3-70b-versatile',
  },
  openrouter: {
    fast: 'google/gemini-2.5-flash',
    smart: 'meta-llama/llama-3.3-70b-instruct',
    json: 'meta-llama/llama-3.3-70b-instruct',
  },
  gemini: {
    fast: 'gemini-2.5-flash',
    smart: 'gemini-2.5-flash',
    json: 'gemini-2.5-flash',
  },
  openai: {
    fast: 'gpt-4o-mini',
    smart: 'gpt-4o-mini',
    json: 'gpt-4o-mini',
  },
}

export interface ResolvedProviderModel {
  provider: LLMProviderName
  modelId: string
  model: LanguageModelV1
}

export type EnvMap = Record<string, string | undefined>

export function getProviderApiKey(
  provider: LLMProviderName,
  env: EnvMap = process.env
): string | undefined {
  switch (provider) {
    case 'groq':
      return trimNonEmpty(env.GROQ_API_KEY)
    case 'openrouter':
      return trimNonEmpty(env.OPENROUTER_API_KEY)
    case 'gemini':
      return (
        trimNonEmpty(env.GEMINI_API_KEY) ||
        trimNonEmpty(env.GOOGLE_GENERATIVE_AI_API_KEY) ||
        trimNonEmpty(env.GOOGLE_AI_API_KEY)
      )
    case 'openai':
      return trimNonEmpty(env.OPENAI_API_KEY)
  }
}

export function isProviderConfigured(
  provider: LLMProviderName,
  env: EnvMap = process.env
): boolean {
  return Boolean(getProviderApiKey(provider, env))
}

export function getProviderOrder(env: EnvMap = process.env): LLMProviderName[] {
  const raw = trimNonEmpty(env.LLM_PROVIDER_ORDER)
  if (!raw) return [...ALL_PROVIDERS]

  const seen = new Set<LLMProviderName>()
  const ordered: LLMProviderName[] = []
  for (const part of raw.split(',')) {
    const name = part.trim().toLowerCase() as LLMProviderName
    if ((ALL_PROVIDERS as readonly string[]).includes(name) && !seen.has(name)) {
      seen.add(name)
      ordered.push(name)
    }
  }
  return ordered.length > 0 ? ordered : [...ALL_PROVIDERS]
}

export function getConfiguredProviders(env: EnvMap = process.env): LLMProviderName[] {
  return getProviderOrder(env).filter((p) => isProviderConfigured(p, env))
}

export function resolveModelId(
  provider: LLMProviderName,
  task: LLMTask,
  env: EnvMap = process.env
): string {
  const overrideRaw =
    task === 'fast'
      ? trimNonEmpty(env.LLM_MODEL_FAST)
      : trimNonEmpty(env.LLM_MODEL_SMART)

  if (overrideRaw) {
    const colonIdx = overrideRaw.indexOf(':')
    if (colonIdx > 0) {
      const targetProvider = overrideRaw.slice(0, colonIdx).trim().toLowerCase()
      const targetModel = overrideRaw.slice(colonIdx + 1).trim()
      if (targetProvider === provider && targetModel) {
        return targetModel
      }
    } else if (getConfiguredProviders(env)[0] === provider) {
      return overrideRaw
    }
  }

  return DEFAULT_MODELS[provider][task]
}

export function buildProviderModel(
  provider: LLMProviderName,
  task: LLMTask,
  env: EnvMap = process.env
): ResolvedProviderModel | null {
  const apiKey = getProviderApiKey(provider, env)
  if (!apiKey) return null

  const modelId = resolveModelId(provider, task, env)

  switch (provider) {
    case 'groq': {
      const groq = createGroq({ apiKey })
      return { provider, modelId, model: groq(modelId) as unknown as LanguageModelV1 }
    }
    case 'openrouter': {
      const openrouter = createOpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey,
        headers: {
          'HTTP-Referer': trimNonEmpty(env.NEXT_PUBLIC_URL) || 'http://localhost:3010',
          'X-Title': 'Commando',
        },
      })
      return { provider, modelId, model: openrouter(modelId) as unknown as LanguageModelV1 }
    }
    case 'gemini': {
      const google = createGoogleGenerativeAI({ apiKey })
      return { provider, modelId, model: google(modelId) as unknown as LanguageModelV1 }
    }
    case 'openai': {
      const openai = createOpenAI({ apiKey })
      return { provider, modelId, model: openai(modelId) as unknown as LanguageModelV1 }
    }
  }
}

export function getTimeoutMs(env: EnvMap = process.env): number {
  const parsed = Number(env.LLM_TIMEOUT_MS)
  return Number.isFinite(parsed) && parsed >= 500 ? parsed : 20_000
}

export function getDailyCallCap(env: EnvMap = process.env): number {
  const parsed = Number(env.LLM_DAILY_CALL_CAP)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 500
}

function trimNonEmpty(v: string | undefined): string | undefined {
  if (!v) return undefined
  const trimmed = v.trim()
  return trimmed.length > 0 ? trimmed : undefined
}
