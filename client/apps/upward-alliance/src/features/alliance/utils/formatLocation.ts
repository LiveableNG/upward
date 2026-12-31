export interface ListingLocationParts {
  address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
}

/**
 * Formats a listing location without repeating city, state, or country tokens
 * that already appear inside the street/area address (e.g. "Ikoyi, Ikoyi, Lagos").
 */
export function formatListingLocation(parts: ListingLocationParts): string {
  const candidates = [parts.address, parts.city, parts.state, parts.country]
    .map((value) => String(value || '').trim())
    .filter(Boolean)

  if (candidates.length === 0) return ''

  const seenTokens = new Set<string>()
  const output: string[] = []

  for (const segment of candidates) {
    const subParts = segment
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    for (const token of subParts) {
      const key = token.toLowerCase().replace(/\s+/g, ' ')
      if (!seenTokens.has(key)) {
        seenTokens.add(key)
        output.push(token)
      }
    }
  }

  return output.join(', ')
}
