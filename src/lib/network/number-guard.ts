/**
 * Number-preservation guardrail for optional LLM phrasing.
 *
 * The Status agent may ask a language model to polish a one-line executive
 * headline, passing in deterministic numbers from the engine. Every numeric
 * token that appears in the LLM output MUST already appear in the input
 * numbers/facts. If the model invents, rounds differently, or alters any
 * number, we reject the LLM phrasing and keep the deterministic template.
 */

const NUMBER_TOKEN_RE = /\d+(?:,\d{3})*(?:\.\d+)?%?/g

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
      // Also allow the bare numeric part of a percentage (e.g. "68%" allows "68")
      if (tok.endsWith('%')) {
        allowed.add(tok.slice(0, -1))
      }
    }
  }

  const candidateTokens = extractNumericTokens(candidateText)
  const invented = candidateTokens.filter((tok) => {
    if (allowed.has(tok)) return false
    // Allow "68%" if "68" is in allowed (unlikely to invent %, but strict check is better:
    // require exact match or exact bare-number match from a percentage in source)
    return true
  })

  return {
    ok: invented.length === 0,
    inventedTokens: invented,
  }
}
