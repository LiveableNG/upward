import { getAccessToken, setAccessToken, getRefreshToken, setRefreshToken, initStoredTokens } from './auth-token'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

export const API_BASE = (typeof window !== 'undefined' && !Capacitor.isNativePlatform())
  ? '/api/v1'
  : (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:4000/api/v1' : ''))

let cachedAppInfo: { version: string; build: string } | null = null

export async function getAppVersionInfo(): Promise<{ version: string; build: string }> {
  if (cachedAppInfo) return cachedAppInfo
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await App.getInfo()
      cachedAppInfo = { version: info.version || '1.0.0', build: info.build || '1' }
      return cachedAppInfo
    } catch (e) {
      console.warn('[api-client] App.getInfo error:', e)
    }
  }
  cachedAppInfo = { version: '1.0.0', build: '1' }
  return cachedAppInfo
}

// Pre-warm version info asynchronously
if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
  getAppVersionInfo().catch(() => {})
}

let isRefreshing = false
let refreshPromise: Promise<string | null> | null = null

export async function runRefresh(): Promise<string | null> {
  if (isRefreshing && refreshPromise) {
    return refreshPromise
  }

  isRefreshing = true
  refreshPromise = (async () => {
    try {
      await initStoredTokens()
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 15000)

      const storedRefreshToken = getRefreshToken()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (Capacitor.isNativePlatform()) {
        headers['x-client-platform'] = Capacitor.getPlatform()
        if (storedRefreshToken) {
          headers['x-refresh-token'] = storedRefreshToken
        }
      }

      const response = await fetch(`${API_BASE}/user/auth/refresh`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken: storedRefreshToken || undefined }),
        credentials: 'include',
        signal: controller.signal,
      })
      
      clearTimeout(timeoutId)
      
      if (!response.ok) throw new Error('Refresh failed')
      
      const data = await response.json()
      if (data.accessToken) {
        setAccessToken(data.accessToken)
        if (data.refreshToken) {
          setRefreshToken(data.refreshToken)
        }
        return data.accessToken
      }
      return null
    } catch (err) {
      console.warn('[api-client] Token refresh attempt failed:', err)
      return null
    } finally {
      isRefreshing = false
      refreshPromise = null
    }
  })()

  return refreshPromise
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!API_BASE && !path.startsWith('http')) {
    throw new Error(
      'Configuration Error: NEXT_PUBLIC_API_URL is missing. Please check your Xcode Cloud workflow environment variables.'
    )
  }
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`
  
  const makeRequest = async (token: string | null): Promise<T> => {
    const headers: Record<string, string> = {
      ...((options.headers as Record<string, string>) || {}),
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    if (Capacitor.isNativePlatform()) {
      headers['x-client-platform'] = Capacitor.getPlatform()
      if (cachedAppInfo) {
        headers['x-app-version'] = cachedAppInfo.version
        headers['x-app-build'] = cachedAppInfo.build
      }
      if (path.includes('/user/auth/logout')) {
        const rt = getRefreshToken()
        if (rt) {
          headers['x-refresh-token'] = rt
        }
      }
    }

    if (options.body && !headers['Content-Type'] && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
    }

    const isUpload = options.body instanceof FormData
    const isLongRunningExternalFlow =
      path.includes('/rent-vaults') || path.includes('/payments/webhooks/rent-savings')
    const timeoutDuration = isUpload ? 120000 : isLongRunningExternalFlow ? 60000 : 15000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeoutDuration)

    const fetchOptions: RequestInit = {
      credentials: 'include',
      ...options,
      headers,
      signal: controller.signal,
    }

    let res: Response
    try {
      res = await fetch(url, fetchOptions)
    } catch (err: any) {
      clearTimeout(timeoutId)
      if (err?.name === 'AbortError') {
        console.warn(`[api-client] Request timed out after ${timeoutDuration}ms requesting ${url}`)
        throw new Error('Request timed out. Please check your internet connection and try again.')
      }
      console.warn(`[api-client] Network error requesting ${url}:`, err)
      if (err.message === 'Load failed' || err.message === 'Failed to fetch') {
        throw new Error('Unable to reach the server. Please check your internet connection and try again.')
      }
      throw err
    }
    clearTimeout(timeoutId)
    
    if (res.status === 401 && !path.includes('/user/auth/refresh') && !path.includes('/user/auth/login')) {
      if (!isRefreshing) {
        isRefreshing = true
        refreshPromise = runRefresh()
      }
      
      const newToken = await refreshPromise
      if (newToken) {
        return makeRequest(newToken)
      } else {
        throw new Error('Session expired')
      }
    }

    // Handle empty or non-JSON responses safely
    const text = await res.text()
    const contentType = res.headers.get('content-type')
    const isJson = contentType && contentType.includes('application/json')

    let data: any
    if (isJson && text) {
      try {
        data = JSON.parse(text)
      } catch (e) {
        data = text
      }
    } else {
      data = text ? { message: text } : {}
    }

    // Catch HTTP 426 Upgrade Required for in-flight defense
    if (res.status === 426 && typeof window !== 'undefined') {
      console.warn('[api-client] HTTP 426 Upgrade Required received:', data)
      window.dispatchEvent(
        new CustomEvent('upward:version-upgrade-required', {
          detail: data?.data || data,
        }),
      )
    }

    if (!res.ok) {
      const topMessage = Array.isArray(data?.message)
        ? data.message.join(', ')
        : typeof data?.message === 'string'
          ? data.message
          : undefined
      const nestedErrorMessage =
        typeof data?.error === 'string'
          ? data.error
          : typeof data?.error?.message === 'string'
            ? data.error.message
            : undefined
      const error: any = new Error(topMessage || nestedErrorMessage || 'Request failed')
      error.code = data?.code ?? data?.error?.code
      error.status = res.status
      error.data = data
      throw error
    }

    return data as T
  }

  return makeRequest(getAccessToken())
}

export async function requestBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  if (!API_BASE && !path.startsWith('http')) {
    throw new Error(
      'Configuration Error: NEXT_PUBLIC_API_URL is missing. Please check your Xcode Cloud workflow environment variables.'
    )
  }
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`
  
  const makeRequest = async (token: string | null): Promise<Blob> => {
    const headers: Record<string, string> = {
      ...((options.headers as Record<string, string>) || {}),
    }

    if (token && Capacitor.isNativePlatform()) {
      headers['Authorization'] = `Bearer ${token}`
    }

    if (Capacitor.isNativePlatform()) {
      headers['x-client-platform'] = Capacitor.getPlatform()
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 120000)

    let res: Response
    try {
      res = await fetch(url, {
        credentials: 'include',
        ...options,
        headers,
        signal: controller.signal,
      })
    } catch (err: any) {
      clearTimeout(timeoutId)
      console.error(`[api-client] Network error requesting blob ${url}:`, err)
      if (err.name === 'AbortError') {
        throw new Error('Download timed out. Please check your internet connection and try again.')
      }
      if (err.message === 'Load failed' || err.message === 'Failed to fetch') {
        throw new Error('Unable to reach the server. Please check your internet connection and try again.')
      }
      throw err
    }
    
    clearTimeout(timeoutId)

    if (res.status === 401 && !path.includes('/user/auth/refresh')) {
      if (!isRefreshing) {
        isRefreshing = true
        refreshPromise = runRefresh()
      }
      const newToken = await refreshPromise
      if (newToken) return makeRequest(newToken)
      throw new Error('Session expired')
    }

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ message: 'Download failed' }))
      throw new Error(errorData.message || 'Download failed')
    }

    return res.blob()
  }

  return makeRequest(getAccessToken())
}
