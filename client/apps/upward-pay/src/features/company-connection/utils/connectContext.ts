const PENDING_CONNECT_TOKEN_KEY = 'upward_pending_connect_token'

export function savePendingConnectToken(token: string | null | undefined): void {
  if (typeof window === 'undefined') return
  const trimmed = token?.trim()
  try {
    if (trimmed) {
      window.sessionStorage.setItem(PENDING_CONNECT_TOKEN_KEY, trimmed)
    } else {
      window.sessionStorage.removeItem(PENDING_CONNECT_TOKEN_KEY)
    }
  } catch {
    // Ignore storage errors in private browsing contexts
  }
}

export function readPendingConnectToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage.getItem(PENDING_CONNECT_TOKEN_KEY)
  } catch {
    return null
  }
}

export function clearPendingConnectToken(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(PENDING_CONNECT_TOKEN_KEY)
  } catch {
    // Ignore storage errors
  }
}
