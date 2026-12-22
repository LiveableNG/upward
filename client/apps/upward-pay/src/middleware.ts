import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://upward-dev.vercel.app/api/v1'

function isTokenExpired(token: string): boolean {
  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) return true

    const base64 = payloadBase64.replace(/-/g, '+').replace(/_/g, '/')
    const pad = base64.length % 4
    const padded = pad ? base64 + '='.repeat(4 - pad) : base64

    const payload = JSON.parse(atob(padded))
    const now = Math.floor(Date.now() / 1000)

    return payload.exp < now
  } catch {
    return true
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const tokenCookie = request.cookies.get('pay_access_token')
  const hasToken = !!tokenCookie
  const tokenValue = tokenCookie?.value
  const isExpired = tokenValue ? isTokenExpired(tokenValue) : true

  const forwardedHost = request.headers.get('x-forwarded-host')
  const host = forwardedHost || request.headers.get('host')
  const protocol =
    request.headers.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https')
  const baseUrl = `${protocol}://${host}`

  if (pathname.startsWith('/invite/')) {
    const segments = pathname.split('/')
    const uuid = segments[segments.length - 1]
    if (uuid && uuid !== 'invite') {
      try {
        const res = await fetch(`${API_URL}/public/invite/${uuid}`)
        if (res.ok) {
          const data = await res.json()
          if (data?.isWaitlist) {
            return NextResponse.redirect(new URL(`/waitlist/${uuid}${search}`, baseUrl))
          }
        }
      } catch (err) {
        console.error('Error checking waitlist in pay middleware:', err)
      }
    }
  }

  const isAuthPage =
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/invite') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password')

  if (isAuthPage && hasToken && !isExpired) {
    const searchParams = request.nextUrl.searchParams
    const redirectPath = searchParams.get('redirect')
    // If there is an explicit redirect param from a protected route, do not bounce the user back into a loop.
    // Only auto-redirect cleanly authenticated users who landed directly on bare /login or /signup.
    if (!redirectPath || redirectPath === pathname) {
      return NextResponse.redirect(new URL('/dashboard', baseUrl))
    }
  }

  const isProtectedPage =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/kyc') ||
    pathname.startsWith('/transactions')

  if (isProtectedPage && (!hasToken || isExpired)) {
    // If an unauthenticated visitor opens a shared /dashboard/alliance/[uuid] listing link,
    // send them to the public listing preview (/alliance/[uuid]) so they can browse first
    // and only sign in when they take action.
    const allianceDetailMatch = pathname.match(/^\/dashboard\/alliance\/([^/]+)$/)
    if (allianceDetailMatch && allianceDetailMatch[1]) {
      const publicUrl = new URL(`/alliance/${allianceDetailMatch[1]}${search}`, baseUrl)
      const response = NextResponse.redirect(publicUrl)
      if (tokenCookie) {
        response.cookies.delete('pay_access_token')
      }
      return response
    }

    const url = new URL('/login', baseUrl)
    url.searchParams.set('redirect', `${pathname}${search}`)
    const response = NextResponse.redirect(url)
    if (tokenCookie) {
      response.cookies.delete('pay_access_token')
    }
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/dashboard',
    '/dashboard/:path*',
    '/profile',
    '/profile/:path*',
    '/settings',
    '/settings/:path*',
    '/kyc',
    '/kyc/:path*',
    '/transactions',
    '/transactions/:path*',
    '/login',
    '/signup',
    '/invite',
    '/invite/:path*',
    '/fill-record',
    '/fill-record/:path*',
    '/forgot-password',
    '/reset-password',
  ],
}
