export const FORECAST_STALE_MS = 24 * 60 * 60 * 1000
export const JIRA_SYNC_STALE_MS = 60 * 60 * 1000

export interface ForecastStaleness {
  isStale: boolean
  inputsChanged: boolean
  tooOld: boolean
  reason: string | null
  ageLabel: string
  exactTimeUtc: string
}

export interface JiraSyncStaleness {
  isReplay: boolean
  status: 'ok' | 'stale' | 'failed' | 'replay' | 'none'
  label: string | null
}

export function formatRelativeAge(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return 'Checked recently'
  const diffMs = Math.max(0, now.getTime() - then)
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Checked just now'
  if (mins < 60) return `Checked ${mins} minute${mins === 1 ? '' : 's'} ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Checked ${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `Checked ${days} day${days === 1 ? '' : 's'} ago`
}

export function formatExactUtcTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }) + ' UTC'
  )
}

export function evaluateForecastStaleness(params: {
  checkedAt: string | null
  storedInputsHash: string | null
  currentInputsHash: string | null
  now?: Date
}): ForecastStaleness {
  const now = params.now ?? new Date()
  if (!params.checkedAt) {
    return {
      isStale: false,
      inputsChanged: false,
      tooOld: false,
      reason: null,
      ageLabel: 'Not checked yet',
      exactTimeUtc: '',
    }
  }

  const ageMs = now.getTime() - new Date(params.checkedAt).getTime()
  const tooOld = ageMs > FORECAST_STALE_MS
  const inputsChanged =
    params.storedInputsHash !== null &&
    params.currentInputsHash !== null &&
    params.storedInputsHash !== params.currentInputsHash

  let reason: string | null = null
  if (inputsChanged) {
    reason = 'The project changed since this check.'
  } else if (tooOld) {
    reason = 'This check is more than 24 hours old.'
  }

  return {
    isStale: inputsChanged || tooOld,
    inputsChanged,
    tooOld,
    reason,
    ageLabel: formatRelativeAge(params.checkedAt, now),
    exactTimeUtc: formatExactUtcTime(params.checkedAt),
  }
}

export function evaluateJiraSyncStaleness(params: {
  hasConnection: boolean
  isReplay: boolean
  lastSyncStatus?: string | null
  lastSyncedAt?: string | null
  lastSyncError?: string | null
  now?: Date
}): JiraSyncStaleness {
  if (!params.hasConnection) {
    return { isReplay: false, status: 'none', label: null }
  }
  if (params.isReplay) {
    return { isReplay: true, status: 'replay', label: 'Replay of a past release' }
  }
  if (params.lastSyncStatus === 'FAILED') {
    return {
      isReplay: false,
      status: 'failed',
      label: params.lastSyncError
        ? `Last Jira sync failed: ${params.lastSyncError}`
        : 'Last Jira sync failed',
    }
  }
  if (!params.lastSyncedAt) {
    return { isReplay: false, status: 'stale', label: 'Jira has not synced yet' }
  }
  const now = params.now ?? new Date()
  const ageMs = now.getTime() - new Date(params.lastSyncedAt).getTime()
  if (ageMs > JIRA_SYNC_STALE_MS) {
    const hours = Math.max(1, Math.floor(ageMs / (60 * 60 * 1000)))
    return {
      isReplay: false,
      status: 'stale',
      label: `Jira sync is ${hours} hour${hours === 1 ? '' : 's'} old`,
    }
  }
  return { isReplay: false, status: 'ok', label: null }
}
