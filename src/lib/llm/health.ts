import {
  getDailyCallCap,
  getProviderOrder,
  isProviderConfigured,
  resolveModelId,
  type EnvMap,
  type LLMProviderName,
} from './providers'

export interface ProviderHealthEntry {
  name: LLMProviderName
  configured: boolean
  defaultModel: string
  lastOk: string | null
  lastError: string | null
}

export interface LLMHealthSnapshot {
  configuredCount: number
  activeProvider: LLMProviderName | null
  providers: ProviderHealthEntry[]
}

interface ProviderRuntimeStats {
  lastOk: string | null
  lastError: string | null
}

const runtimeStats = new Map<LLMProviderName, ProviderRuntimeStats>()
const dailyCounts = new Map<string, { day: string; count: number }>()

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10)
}

export function recordProviderSuccess(provider: LLMProviderName): void {
  const prev = runtimeStats.get(provider) ?? { lastOk: null, lastError: null }
  runtimeStats.set(provider, {
    ...prev,
    lastOk: new Date().toISOString(),
  })
}

export function recordProviderError(provider: LLMProviderName, error: unknown): void {
  const prev = runtimeStats.get(provider) ?? { lastOk: null, lastError: null }
  const msg = sanitizeErrorMessage(error)
  runtimeStats.set(provider, {
    ...prev,
    lastError: msg,
  })
}

export function checkAndIncrementDailyCap(
  projectId?: string,
  env: EnvMap = process.env
): { allowed: boolean; count: number; cap: number } {
  const cap = getDailyCallCap(env)
  const key = projectId || '__global__'
  const day = todayUtcKey()
  const entry = dailyCounts.get(key)

  if (!entry || entry.day !== day) {
    dailyCounts.set(key, { day, count: 1 })
    return { allowed: true, count: 1, cap }
  }

  if (entry.count >= cap) {
    return { allowed: false, count: entry.count, cap }
  }

  entry.count += 1
  return { allowed: true, count: entry.count, cap }
}

export function getLLMHealth(env: EnvMap = process.env): LLMHealthSnapshot {
  const order = getProviderOrder(env)
  const providers: ProviderHealthEntry[] = order.map((name) => {
    const configured = isProviderConfigured(name, env)
    const stats = runtimeStats.get(name)
    return {
      name,
      configured,
      defaultModel: resolveModelId(name, 'smart', env),
      lastOk: stats?.lastOk ?? null,
      lastError: stats?.lastError ?? null,
    }
  })

  const configured = providers.filter((p) => p.configured)
  return {
    configuredCount: configured.length,
    activeProvider: configured[0]?.name ?? null,
    providers,
  }
}

export function resetLLMRuntimeState(): void {
  runtimeStats.clear()
  dailyCounts.clear()
}

/** Never leak secrets or raw API keys in health responses or logs. */
function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unknown error')
  return raw
    .replace(/(sk-[A-Za-z0-9_-]{8,}|gsk_[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,})/g, '[redacted]')
    .slice(0, 240)
}
