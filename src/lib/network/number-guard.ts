/**
 * Number-preservation and probabilistic-wording guardrails for optional LLM phrasing.
 *
 * The Status agent may ask a language model to polish a one-line executive
 * headline, passing in deterministic numbers from the engine.
 * 1. Every numeric token in the LLM output MUST already appear in the input facts.
 * 2. Certainty/overclaiming words ("ensures", "guarantees", "definitely", etc.)
 *    are rejected whenever on-time probability is below 99%.
 * On any violation, we keep the deterministic template.
 */

const NUMBER_TOKEN_RE = /\d+(?:,\d{3})*(?:\.\d+)?%?/g

const OVERCLAIM_WORD_RE =
  /\b(ensures?|ensured|ensuring|guarantees?|guaranteed|guaranteeing|certain(?:ly)?|definitely|locks?\s+in|locked\s+in|assures?|assured|secures?|secured)\b/i

function normalizeToken(token: string): string {
  return token.replace(/,/g, '').trim()
}

export function extractNumericTokens(text: string): string[] {
  const matches = text.match(NUMBER_TOKEN_RE)
  if (!matches) return []
  return matches.map(normalizeToken)
}

export function verifyNoInventedNumbers(
  candidateText: string,
  allowedSourceTexts: string[]
): { ok: boolean; inventedTokens: string[] } {
  const allowed = new Set<string>()
  for (const src of allowedSourceTexts) {
    for (const tok of extractNumericTokens(src)) {
      allowed.add(tok)
      if (tok.endsWith('%')) {
        allowed.add(tok.slice(0, -1))
      }
    }
  }

  const candidateTokens = extractNumericTokens(candidateText)
  const invented = candidateTokens.filter((tok) => !allowed.has(tok))

  return {
    ok: invented.length === 0,
    inventedTokens: invented,
  }
}

export function verifyNoOverclaiming(
  candidateText: string,
  onTimeProbability: number | null
): { ok: boolean; matched: string | null } {
  if (onTimeProbability !== null && onTimeProbability >= 0.99) {
    return { ok: true, matched: null }
  }
  const match = candidateText.match(OVERCLAIM_WORD_RE)
  return match ? { ok: false, matched: match[0] } : { ok: true, matched: null }
}
