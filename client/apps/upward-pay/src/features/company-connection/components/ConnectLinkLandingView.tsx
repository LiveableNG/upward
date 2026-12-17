'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, Building2, Check, Copy } from 'lucide-react'
import { UpwardLogo } from '@/components/PoweredByUpward'
import { useAuth } from '@/features/auth/AuthContext'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import { useResolvePublicCompanyLink } from '../hooks/useCompanyConnection'
import { savePendingConnectToken } from '../utils/connectContext'
import '@/styles/company-connection.css'

interface ConnectLinkLandingViewProps {
  token: string | null
}

export function ConnectLinkLandingView({ token }: ConnectLinkLandingViewProps) {
  const router = useRouter()
  const { isLoggedIn, loading: authLoading } = useAuth()
  const [copied, setCopied] = useState(false)

  const linkQuery = useResolvePublicCompanyLink(token)

  useEffect(() => {
    if (token) {
      savePendingConnectToken(token)
    }
  }, [token])

  useEffect(() => {
    if (authLoading || !isLoggedIn) return
    if (!token) {
      router.replace(`${SETUP_PATHS.connect}?linkError=invalid`)
      return
    }
    if (linkQuery.data) {
      router.replace(`${SETUP_PATHS.connect}?token=${encodeURIComponent(token)}`)
    } else if (linkQuery.isError) {
      const errCode = (linkQuery.error as { data?: { code?: string } })?.data?.code
      const reason = errCode === 'LINK_EXPIRED' ? 'expired' : 'invalid'
      router.replace(`${SETUP_PATHS.connect}?linkError=${reason}`)
    }
  }, [authLoading, isLoggedIn, token, linkQuery.data, linkQuery.isError, linkQuery.error, router])

  const handleCopyCode = async () => {
    if (!linkQuery.data?.code) return
    try {
      await navigator.clipboard.writeText(linkQuery.data.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API unavailable
    }
  }

  const handleContinueToSignup = () => {
    if (token) {
      savePendingConnectToken(token)
      router.push(`/signup?mode=signup&connectToken=${encodeURIComponent(token)}`)
    } else {
      router.push('/signup?mode=signup')
    }
  }

  const handleContinueToLogin = () => {
    if (token) {
      savePendingConnectToken(token)
      const redirect = `${SETUP_PATHS.connect}?token=${encodeURIComponent(token)}`
      router.push(`/signup?mode=login&redirect=${encodeURIComponent(redirect)}`)
    } else {
      router.push('/signup?mode=login')
    }
  }

  return (
    <main className="connect-landing">
      <div className="connect-landing__card">
        <div className="connect-landing__brand">
          <UpwardLogo size={28} color="var(--clay)" />
        </div>

        {!token || linkQuery.isError ? (
          <>
            <div className="connect-landing__header">
              <div
                className="company-connect__banner company-connect__banner--error"
                role="alert"
                style={{ textAlign: 'left' }}
              >
                <AlertCircle size={17} className="company-connect__banner-icon" aria-hidden />
                <span>
                  {(linkQuery.error as { message?: string })?.message ||
                    'This connection link is not valid or is no longer active.'}
                </span>
              </div>
              <h1 className="connect-landing__title">Connect to your community</h1>
              <p className="connect-landing__subtitle">
                Sign up or sign in to enter your community code directly in Upward Pay.
              </p>
            </div>

            <div className="connect-landing__actions">
              <button
                type="button"
                className="connect-landing__primary-btn"
                onClick={() => router.push('/signup?mode=signup')}
              >
                <span>Create an account</span>
                <ArrowRight size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="connect-landing__secondary-btn"
                onClick={() => router.push('/signup?mode=login')}
              >
                Sign in
              </button>
            </div>
          </>
        ) : linkQuery.isLoading || !linkQuery.data ? (
          <div className="company-connect">
            <div className="company-connect__skeleton animate-pulse" />
            <div className="company-connect__skeleton animate-pulse" />
          </div>
        ) : (
          <>
            <div className="connect-landing__header">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  marginBottom: 4,
                }}
              >
                <span className="company-connect__selected-icon" aria-hidden>
                  <Building2 size={20} />
                </span>
              </div>
              <h1 className="connect-landing__title">
                Connect to {linkQuery.data.company.name}
              </h1>
              <p className="connect-landing__subtitle">
                Create your Upward Pay account to link your property and unit with{' '}
                {linkQuery.data.company.name}.
              </p>
            </div>

            <div className="connect-landing__code-box">
              <div className="connect-landing__code-meta">
                <span className="connect-landing__code-label">Community code</span>
                <span className="connect-landing__code-value">{linkQuery.data.code}</span>
              </div>
              <button
                type="button"
                className="connect-landing__copy-btn"
                onClick={handleCopyCode}
              >
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <p className="company-connect__hint" style={{ textAlign: 'center' }}>
              Using the mobile app? Copy this code and enter it after signing up.
            </p>

            <div className="connect-landing__actions">
              <button
                type="button"
                className="connect-landing__primary-btn"
                onClick={handleContinueToSignup}
              >
                <span>Continue to sign up</span>
                <ArrowRight size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="connect-landing__secondary-btn"
                onClick={handleContinueToLogin}
              >
                Already have an account? Sign in
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
