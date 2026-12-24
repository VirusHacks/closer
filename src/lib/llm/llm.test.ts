import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  generateObjectSafe,
  generateTextSafe,
  getConfiguredProviders,
  getLLMHealth,
  getModel,
  getProviderOrder,
  LLMAllProvidersFailedError,
  LLMCallCapError,
  NoLLMProviderError,
  resetLLMRuntimeState,
  resolveModelId,
  type LLMProviderName,
} from './index'

function fakeModel(provider: LLMProviderName, modelId: string) {
  return {
    provider,
    modelId,
    model: { provider, modelId } as any,
  }
}

describe('src/lib/llm provider layer', () => {
  beforeEach(() => {
    resetLLMRuntimeState()
  })

  it('resolves provider order, env overrides, and GOOGLE_GENERATIVE_AI_API_KEY alias', () => {
    const env: Record<string, string | undefined> = {
      GOOGLE_GENERATIVE_AI_API_KEY: 'gem-key',
      GROQ_API_KEY: 'groq-key',
      LLM_PROVIDER_ORDER: 'gemini,groq,invalid,gemini',
      LLM_MODEL_FAST: 'groq:llama-3.1-8b-instant-custom',
      LLM_MODEL_SMART: 'gemini:gemini-2.5-pro',
    }

    expect(getProviderOrder(env)).toEqual(['gemini', 'groq'])
    expect(getConfiguredProviders(env)).toEqual(['gemini', 'groq'])
    expect(resolveModelId('groq', 'fast', env)).toBe('llama-3.1-8b-instant-custom')
    expect(resolveModelId('gemini', 'smart', env)).toBe('gemini-2.5-pro')
    expect(getModel('smart', env).provider).toBe('gemini')
  })

  it('throws NoLLMProviderError with clear message when no key is configured', async () => {
    const emptyEnv: Record<string, string | undefined> = {}
    expect(() => getModel('fast', emptyEnv)).toThrow(NoLLMProviderError)
    await expect(
      generateTextSafe({ prompt: 'hi', env: emptyEnv })
    ).rejects.toThrow(/Add an AI key/)
  })

  it('falls back to the next provider on 429 rate limit', async () => {
    const env: Record<string, string | undefined> = {
      GROQ_API_KEY: 'gsk_test_secret_123456',
      OPENROUTER_API_KEY: 'sk-or-test-secret-123456',
      LLM_PROVIDER_ORDER: 'groq,openrouter',
    }

    const called: string[] = []
    const generateTextImpl = vi.fn(async (opts: any) => {
      called.push(opts.model.provider)
      if (opts.model.provider === 'groq') {
        const err: any = new Error('429 Too Many Requests with key gsk_test_secret_123456')
        err.statusCode = 429
        throw err
      }
      return { text: 'hello from openrouter', usage: { totalTokens: 12 } } as any
    })

    const res = await generateTextSafe({
      prompt: 'test',
      env,
      _deps: {
        generateTextImpl,
        buildModelImpl: (p, t) => fakeModel(p, `${p}-${t}`),
      },
    })

    expect(called).toEqual(['groq', 'openrouter'])
    expect(res.provider).toBe('openrouter')
    expect(res.text).toBe('hello from openrouter')

    // Health records error without leaking the API key
    const health = getLLMHealth(env)
    const groqHealth = health.providers.find((p) => p.name === 'groq')
    const orHealth = health.providers.find((p) => p.name === 'openrouter')
    expect(groqHealth?.lastError).toContain('[redacted]')
    expect(groqHealth?.lastError).not.toContain('gsk_test_secret_123456')
    expect(orHealth?.lastOk).toBeTruthy()
  })

  it('falls back to the next provider on timeout', async () => {
    const env: Record<string, string | undefined> = {
      GROQ_API_KEY: 'gsk_1',
      GEMINI_API_KEY: 'gem_1',
      LLM_PROVIDER_ORDER: 'groq,gemini',
    }

    const generateTextImpl = vi.fn(async (opts: any) => {
      if (opts.model.provider === 'groq') {
        await new Promise((resolve) => setTimeout(resolve, 200))
        return { text: 'too slow' } as any
      }
      return { text: 'fast gemini' } as any
    })

    const res = await generateTextSafe({
      prompt: 'test',
      timeoutMs: 30,
      env,
      _deps: {
        generateTextImpl,
        buildModelImpl: (p, t) => fakeModel(p, `${p}-${t}`),
      },
    })

    expect(res.provider).toBe('gemini')
    expect(res.text).toBe('fast gemini')
  })

  it('generateObjectSafe falls back to JSON-mode text and then next provider on invalid JSON', async () => {
    const env: Record<string, string | undefined> = {
      GROQ_API_KEY: 'gsk_1',
      OPENROUTER_API_KEY: 'or_1',
      LLM_PROVIDER_ORDER: 'groq,openrouter',
    }
    const schema = z.object({ summary: z.string(), count: z.number() })

    const generateObjectImpl = vi.fn(async () => {
      throw new Error('structured output not supported')
    })

    const generateTextImpl = vi.fn(async (opts: any) => {
      if (opts.model.provider === 'groq') {
        return { text: 'not valid json at all' } as any
      }
      return { text: '```json\n{"summary":"ok","count":3}\n```' } as any
    })

    const res = await generateObjectSafe({
      schema,
      prompt: 'give json',
      env,
      _deps: {
        generateObjectImpl,
        generateTextImpl,
        buildModelImpl: (p, t) => fakeModel(p, `${p}-${t}`),
      },
    })

    expect(res.provider).toBe('openrouter')
    expect(res.mode).toBe('json-fallback')
    expect(res.object).toEqual({ summary: 'ok', count: 3 })
  })

  it('enforces LLM_DAILY_CALL_CAP per project', async () => {
    const env: Record<string, string | undefined> = {
      GROQ_API_KEY: 'gsk_1',
      LLM_DAILY_CALL_CAP: '2',
    }
    const deps = {
      generateTextImpl: vi.fn(async () => ({ text: 'ok' }) as any),
      buildModelImpl: (p: LLMProviderName, t: any) => fakeModel(p, `${p}-${t}`),
    }

    await generateTextSafe({ prompt: '1', projectId: 'p1', env, _deps: deps })
    await generateTextSafe({ prompt: '2', projectId: 'p1', env, _deps: deps })
    await expect(
      generateTextSafe({ prompt: '3', projectId: 'p1', env, _deps: deps })
    ).rejects.toThrow(LLMCallCapError)

    // Different project still allowed
    const other = await generateTextSafe({ prompt: '1', projectId: 'p2', env, _deps: deps })
    expect(other.text).toBe('ok')
  })

  it('throws LLMAllProvidersFailedError when every configured provider fails', async () => {
    const env: Record<string, string | undefined> = {
      GROQ_API_KEY: 'gsk_1',
      GEMINI_API_KEY: 'gem_1',
      LLM_PROVIDER_ORDER: 'groq,gemini',
    }
    await expect(
      generateTextSafe({
        prompt: 'fail all',
        env,
        _deps: {
          generateTextImpl: vi.fn(async () => {
            throw new Error('upstream 500')
          }),
          buildModelImpl: (p, t) => fakeModel(p, `${p}-${t}`),
        },
      })
    ).rejects.toThrow(LLMAllProvidersFailedError)
  })
})
