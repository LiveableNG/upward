const PENDING_CO_RESIDENT_TOKEN_KEY = 'upward_pending_co_resident_token'

export function savePendingCoResidentToken(token: string | null | undefined): void {
  if (typeof window === 'undefined') return
  const trimmed = token?.trim()
  try {
    if (trimmed) {
      window.sessionStorage.setItem(PENDING_CO_RESIDENT_TOKEN_KEY, trimmed)
    } else {
      window.sessionStorage.removeItem(PENDING_CO_RESIDENT_TOKEN_KEY)
    }
  } catch {
    // Ignore storage errors in private browsing contexts
  }
}

export function readPendingCoResidentToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage.getItem(PENDING_CO_RESIDENT_TOKEN_KEY)
  } catch {
    return null
  }
}

export function clearPendingCoResidentToken(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(PENDING_CO_RESIDENT_TOKEN_KEY)
  } catch {
    // Ignore storage errors
  }
}
