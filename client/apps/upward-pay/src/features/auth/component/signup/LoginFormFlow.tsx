'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronLeft,
  Mail,
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  Fingerprint,
  Loader2,
  AlertCircle,
  Sparkles,
  Phone,
  KeyRound,
  MessageSquare,
  MessageCircle,
} from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { UpwardLogo } from '@/components/PoweredByUpward'
import { useLogin } from '@/features/auth/hooks/useLogin'
import { useToast } from '@/components/common/Toast'
import { requestOTP, loginWithOTP, checkEmail, verifyOTP } from '@/features/auth/services/authService'
import { OTPInput } from '@/components/common/OTPInput'
import { GoogleSignInButton } from '@/features/auth/components/GoogleSignInButton'
import { AppleSignInButton } from '@/features/auth/components/AppleSignInButton'
import { isValidEmail } from '@/lib/utils'

type LoginMethod = 'password' | 'code'

interface LoginFormFlowProps {
  onBackToWelcome: () => void
  onRedirectToSignup?: (email: string) => void
  initialEmail?: string
}

function getLoginErrorMessage(error: unknown): string {
  if (!error) return ''
  if (error instanceof Error) {
    if (error.message && error.message !== '[object Object]') return error.message
    const data = (error as { data?: { message?: string | { message?: string } } }).data
    const nested = data?.message
    if (typeof nested === 'string') return nested
    if (nested && typeof nested === 'object' && nested.message) return nested.message
  }
  return 'Invalid credentials'
}

export function LoginFormFlow({ onBackToWelcome, onRedirectToSignup, initialEmail = '' }: LoginFormFlowProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirect = searchParams.get('redirect') || '/dashboard'
  const {
    login: doLogin,
    otpLogin,
    loading: loginLoading,
    error: loginError,
  } = useLogin(redirect)

  const [loginEmail, setLoginEmail] = useState(initialEmail)
  const [loginPhone, setLoginPhone] = useState('')
  const [identifierType, setIdentifierType] = useState<'email' | 'phone'>('email')
  const [phoneChannel, setPhoneChannel] = useState<'SMS' | 'WHATSAPP'>('SMS')
  const [loginPassword, setLoginPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password')
  const [step, setStep] = useState<'login' | 'otp'>('login')
  const [isRequestingOTP, setIsRequestingOTP] = useState(false)
  const [effectiveContext, setEffectiveContext] = useState<'LOGIN' | 'WAITLIST' | 'INVITE'>('LOGIN')
  const [otpError, setOtpError] = useState<string | null>(null)

  const [isNative, setIsNative] = useState(false)

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform())
  }, [])

  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [emailExists, setEmailExists] = useState(false)
  const [isInvited, setIsInvited] = useState(false)
  const [isWaitlist, setIsWaitlist] = useState(false)
  const [authProvider, setAuthProvider] = useState('email')
  const emailCheckTimeout = useRef<NodeJS.Timeout | null>(null)

  const { error: toastError } = useToast()

  const isGoogleOnly = authProvider === 'google' && emailExists
  const isAppleOnly = authProvider === 'apple' && emailExists
  const isSpecialAccount = isInvited || isWaitlist
  const isBusy = loginLoading || isRequestingOTP || isCheckingEmail

  useEffect(() => {
    if (initialEmail) {
      setLoginEmail(initialEmail)
    }
  }, [initialEmail])

  useEffect(() => {
    setEmailExists(false)
    setIsInvited(false)
    setIsWaitlist(false)
    setAuthProvider('email')

    if (identifierType === 'email' && loginEmail && isValidEmail(loginEmail)) {
      setIsCheckingEmail(true)
      if (emailCheckTimeout.current) clearTimeout(emailCheckTimeout.current)
      emailCheckTimeout.current = setTimeout(async () => {
        try {
          const res = await checkEmail(loginEmail, 'email')
          setEmailExists(res.exists)
          setIsInvited(res.isInvited ?? false)
          setIsWaitlist(res.isWaitlist ?? false)
          setAuthProvider(res.authProvider ?? 'email')
        } catch (err) {
          console.error('Email check failed', err)
        } finally {
          setIsCheckingEmail(false)
        }
      }, 800)
    } else if (identifierType === 'phone' && loginPhone && loginPhone.length >= 10) {
      setIsCheckingEmail(true)
      if (emailCheckTimeout.current) clearTimeout(emailCheckTimeout.current)
      emailCheckTimeout.current = setTimeout(async () => {
        try {
          // ensure +234 or country code
          const fullPhone = loginPhone.startsWith('+') ? loginPhone : `+234${loginPhone.replace(/^0/, '')}`
          const res = await checkEmail(fullPhone, 'phone')
          setEmailExists(res.exists)
          setIsInvited(res.isInvited ?? false)
          setIsWaitlist(res.isWaitlist ?? false)
          setAuthProvider(res.authProvider ?? 'email')
        } catch (err) {
          console.error('Phone check failed', err)
        } finally {
          setIsCheckingEmail(false)
        }
      }, 800)
    } else {
      setIsCheckingEmail(false)
    }

    return () => {
      if (emailCheckTimeout.current) clearTimeout(emailCheckTimeout.current)
    }
  }, [loginEmail, loginPhone, identifierType])


  const handleRequestOTP = async (customContext?: 'WAITLIST' | 'INVITE', channel?: 'SMS' | 'WHATSAPP') => {
    if (identifierType === 'email') {
      if (!loginEmail) {
        toastError('Please enter your email address first.')
        return
      }
      if (!isValidEmail(loginEmail)) {
        toastError('Please enter a valid email address with a domain (e.g. name@example.com)')
        return
      }
    }
    if (identifierType === 'phone' && !loginPhone) {
      toastError('Please enter your phone number first.')
      return
    }

    setIsRequestingOTP(true)
    const context = customContext || 'LOGIN'
    setEffectiveContext(context)

    const identifier = identifierType === 'phone' ? (loginPhone.startsWith('+') ? loginPhone : `+234${loginPhone.replace(/^0/, '')}`) : loginEmail

    try {
      await requestOTP(identifier, context, identifierType, channel || phoneChannel)
      setStep('otp')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send verification code'
      toastError(message)
    } finally {
      setIsRequestingOTP(false)
    }
  }

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault()

    if (identifierType === 'email' && !isValidEmail(loginEmail)) {
      toastError('Please enter a valid email address with a domain (e.g. name@example.com)')
      return
    }

    if (emailExists && isInvited) {
      await handleRequestOTP('INVITE')
      return
    }

    if (emailExists && isWaitlist) {
      await handleRequestOTP('WAITLIST')
      return
    }

    const identifier = identifierType === 'phone' ? (loginPhone.startsWith('+') ? loginPhone : `+234${loginPhone.replace(/^0/, '')}`) : loginEmail

    if (loginMethod === 'password') {
      doLogin(identifier, loginPassword, identifierType)
      return
    }

    if (loginMethod !== 'code') return

    await handleRequestOTP()
  }

  const handleVerifyOTP = async (otp: string) => {
    setOtpError(null)
    const identifier = identifierType === 'phone' ? (loginPhone.startsWith('+') ? loginPhone : `+234${loginPhone.replace(/^0/, '')}`) : loginEmail
    
    if (effectiveContext === 'LOGIN') {
      try {
        await otpLogin(identifier, otp, identifierType)
      } catch (err: unknown) {
        setOtpError(getLoginErrorMessage(err))
      }
    } else {
      try {
        const verification = await verifyOTP(identifier, otp, effectiveContext, identifierType)
        if (!verification.success) {
          setOtpError(verification.message || 'Invalid verification code')
          return
        }

        if (effectiveContext === 'WAITLIST' && verification.inviteToken) {
          const path = `/waitlist/${verification.inviteToken}`
          if (Capacitor.isNativePlatform()) {
            router.push(`/signup?mode=waitlist&uuid=${verification.inviteToken}`)
          } else {
            router.push(path)
          }
        } else if (effectiveContext === 'INVITE' && verification.inviteToken) {
          const path = `/invite/${verification.inviteToken}`
          if (Capacitor.isNativePlatform()) {
            router.push(`/signup?mode=invite&token=${verification.inviteToken}`)
          } else {
            router.push(path)
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Verification failed'
        setOtpError(message)
      }
    }
  }

  const goToSignup = () => {
    const identifier = identifierType === 'phone' ? loginPhone : loginEmail
    if (onRedirectToSignup) {
      onRedirectToSignup(identifier)
    } else {
      router.push(`/signup?mode=signup&email=${encodeURIComponent(identifier)}`)
    }
  }

  const canContinuePassword =
    ((identifierType === 'email' && !!loginEmail) || (identifierType === 'phone' && !!loginPhone)) &&
    !!loginPassword &&
    emailExists &&
    !isSpecialAccount &&
    !isGoogleOnly &&
    !isAppleOnly

  const canContinueCode =
    ((identifierType === 'email' && !!loginEmail) || (identifierType === 'phone' && !!loginPhone)) &&
    emailExists &&
    !isSpecialAccount

  const canContinue = loginMethod === 'password' ? canContinuePassword : loginMethod === 'code' ? canContinueCode : false

  const loginErrorMessage = getLoginErrorMessage(loginError)

  if (step === 'otp') {
    return (
      <div className="auth-shell auth-shell--login">
        <div className="auth-shell__top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="auth-shell__back" onClick={() => setStep('login')} disabled={loginLoading}>
            <ChevronLeft size={20} />
          </button>
          {!isNative && (
            <a 
              href={process.env.NEXT_PUBLIC_WEB_URL || 'https://upward.goodtenants.io'}
              style={{ 
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--text-muted)',
                fontSize: '13px',
                fontWeight: 500,
                textDecoration: 'none',
                transition: 'color 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.color = 'var(--text)'}
              onMouseOut={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
            >
              Back to Website
            </a>
          )}
        </div>
        {isNative ? (
          <div className="auth-shell__brand">
            <UpwardLogo size={28} color="var(--clay)" />
          </div>
        ) : (
          <a href={process.env.NEXT_PUBLIC_WEB_URL || 'https://upward.goodtenants.io'} className="auth-shell__brand">
            <UpwardLogo size={28} color="var(--clay)" />
          </a>
        )}
        <div className="auth-stage">
          <OTPInput
            email={identifierType === 'phone' ? loginPhone : loginEmail}
            onVerify={handleVerifyOTP}
            onResend={(channel) => handleRequestOTP(effectiveContext === 'LOGIN' ? undefined : effectiveContext, channel)}
            onChangeEmail={() => setStep('login')}
            isLoading={loginLoading || isRequestingOTP}
            error={otpError || loginErrorMessage}
          />
        </div>
      </div>
    )
  }


  return (
    <div className="auth-shell auth-shell--login">
      <div className="auth-shell__top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="auth-shell__back" onClick={onBackToWelcome}>
          <ChevronLeft size={20} />
        </button>
        {!isNative && (
          <a 
            href={process.env.NEXT_PUBLIC_WEB_URL || 'https://upward.goodtenants.io'}
            style={{ 
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--text-muted)',
              fontSize: '13px',
              fontWeight: 500,
              textDecoration: 'none',
              transition: 'color 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.color = 'var(--text)'}
            onMouseOut={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            Back to Website
          </a>
        )}
      </div>

      {isNative ? (
        <div className="auth-shell__brand">
          <UpwardLogo size={28} color="var(--clay)" />
        </div>
      ) : (
        <a href={process.env.NEXT_PUBLIC_WEB_URL || 'https://upward.goodtenants.io'} className="auth-shell__brand">
          <UpwardLogo size={28} color="var(--clay)" />
        </a>
      )}

      <div className="auth-stage">
        <div className="auth-stage__header">
          <h1 className="auth-stage__title">Welcome back</h1>
          <p className="auth-stage__subtitle">Sign in with Apple, Google, password, or a verification code.</p>
        </div>

        <div className="auth-social-stack">
          <AppleSignInButton />
          <GoogleSignInButton />
        </div>

        <div className="auth-divider">
          <span>OR</span>
        </div>

        <form className="auth-form" onSubmit={handleContinue}>
          {loginError && loginMethod === 'password' && (
            <div className="auth-form__error">{loginErrorMessage}</div>
          )}

          <div className="auth-form__field">
            <div className="auth-identifier-tabs" role="tablist" aria-label="Sign-in with">
              <button
                type="button"
                role="tab"
                aria-selected={identifierType === 'email'}
                className={`auth-identifier-tabs__tab ${identifierType === 'email' ? 'is-active' : ''}`}
                onClick={() => {
                  setIdentifierType('email')
                  setEmailExists(false)
                }}
              >
                <Mail size={15} />
                <span>Email</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={identifierType === 'phone'}
                className={`auth-identifier-tabs__tab ${identifierType === 'phone' ? 'is-active' : ''}`}
                onClick={() => {
                  setIdentifierType('phone')
                  setEmailExists(false)
                }}
              >
                <Phone size={15} />
                <span>Phone Number</span>
              </button>
            </div>
            
            {identifierType === 'email' ? (
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  id="login-email"
                  type="email"
                  placeholder="sarah@email.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  autoComplete="username"
                  required={identifierType === 'email'}
                />
                {isCheckingEmail && <Loader2 className="input-spinner animate-spin" size={16} />}
              </div>
            ) : (
              <div className="auth-phone-input">
                <div className="auth-phone-input__prefix">
                  <span>+234</span>
                </div>
                <input 
                  id="login-phone"
                  type="tel" 
                  inputMode="numeric"
                  placeholder="800 000 0000" 
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  autoComplete="tel"
                  required={identifierType === 'phone'}
                />
                {isCheckingEmail && <Loader2 className="input-spinner animate-spin" size={16} />}
              </div>
            )}

            {!isCheckingEmail && identifierType === 'email' && loginEmail && loginEmail.includes('@') && !emailExists && (
              <div className="auth-field-hint auth-field-hint--error">
                <AlertCircle size={12} /> Account not found.{' '}
                <button type="button" className="auth-field-hint__link" onClick={goToSignup}>
                  Sign up instead?
                </button>
              </div>
            )}

            {!isCheckingEmail && identifierType === 'phone' && loginPhone && loginPhone.length >= 10 && !emailExists && (
              <div className="auth-field-hint auth-field-hint--error">
                <AlertCircle size={12} /> Account not found.{' '}
                <button type="button" className="auth-field-hint__link" onClick={goToSignup}>
                  Sign up instead?
                </button>
              </div>
            )}

            {emailExists && isInvited && (
              <div className="auth-field-hint auth-field-hint--accent">
                <AlertCircle size={12} /> Your account is ready to claim. Verify your email to set your password.
              </div>
            )}

            {emailExists && isWaitlist && (
              <div className="auth-field-hint auth-field-hint--accent">
                <Sparkles size={12} /> You have priority access! Verify your email to claim your account.
              </div>
            )}
          </div>

          {emailExists && isSpecialAccount && (
            <button
              id="login-claim-submit"
              className="btn btn--primary btn--full btn--pay auth-form__mt-6"
              type="button"
              disabled={isRequestingOTP}
              onClick={() => handleRequestOTP(isInvited ? 'INVITE' : 'WAITLIST')}
            >
              {isRequestingOTP ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Sending code…
                </>
              ) : (
                <>
                  {isInvited ? 'Send verification code' : 'Claim your account'}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          )}

          {!isSpecialAccount && (
            <>
              {isGoogleOnly && (
                <div className="auth-field-hint auth-field-hint--accent" style={{ marginTop: '10px' }}>
                  <AlertCircle size={12} /> This account uses Google sign-in. Use the Google button above.
                </div>
              )}

              {isAppleOnly && (
                <div className="auth-field-hint auth-field-hint--accent" style={{ marginTop: '10px' }}>
                  <AlertCircle size={12} /> This account uses Apple sign-in. Use the Apple button above.
                </div>
              )}

              {loginMethod === 'password' ? (
                <div className="auth-form__field auth-form__field--password">
                  <div className="auth-form__label-row">
                    <label htmlFor="login-password">Password</label>
                    <button
                      type="button"
                      className="auth-form__link auth-form__link--quiet"
                      onClick={() => router.push('/forgot-password')}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="input-with-icon">
                    <Lock size={17} />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="auth-code-card">
                  <div className="auth-code-card__header">
                    <KeyRound size={16} className="auth-code-card__icon" />
                    <span>Instant sign-in with verification code</span>
                  </div>
                  <p className="auth-code-card__desc">
                    We&apos;ll send a 6-digit verification code to{' '}
                    <strong>
                      {identifierType === 'email'
                        ? loginEmail || 'your email'
                        : loginPhone
                        ? `+234 ${loginPhone}`
                        : 'your phone number'}
                    </strong>
                    .
                  </p>
                  {identifierType === 'phone' && (
                    <div className="auth-channel-selector">
                      <span className="auth-channel-selector__label">Send via:</span>
                      <div className="auth-channel-selector__chips">
                        <button
                          type="button"
                          className={`auth-channel-chip ${phoneChannel === 'SMS' ? 'is-active' : ''}`}
                          onClick={() => setPhoneChannel('SMS')}
                        >
                          <MessageSquare size={13} />
                          <span>SMS</span>
                        </button>
                        <button
                          type="button"
                          className={`auth-channel-chip ${phoneChannel === 'WHATSAPP' ? 'is-active' : ''}`}
                          onClick={() => setPhoneChannel('WHATSAPP')}
                        >
                          <MessageCircle size={13} />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                id="login-submit"
                className="btn btn--primary btn--full btn--pay auth-form__mt-6"
                type="submit"
                disabled={isBusy || !canContinue}
              >
                {loginLoading || isRequestingOTP ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    {loginMethod === 'code' ? 'Sending code…' : 'Logging in…'}
                  </>
                ) : (
                  <>
                    {loginMethod === 'code' ? 'Send verification code' : 'Log in'}
                    <ArrowRight size={17} />
                  </>
                )}
              </button>

              <div className="auth-secondary-switch">
                {loginMethod === 'password' ? (
                  <button
                    type="button"
                    className="auth-secondary-switch__btn"
                    onClick={() => setLoginMethod('code')}
                  >
                    <KeyRound size={14} />
                    <span>Log in with verification code instead</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="auth-secondary-switch__btn"
                    onClick={() => setLoginMethod('password')}
                  >
                    <Lock size={14} />
                    <span>Use password instead</span>
                  </button>
                )}
              </div>
            </>
          )}
        </form>

        <p className="auth-signup-footer">
          Don&apos;t have an account?{' '}
          <button type="button" className="auth-signup-footer__link" onClick={goToSignup}>
            Sign up
          </button>
        </p>
      </div>
    </div>
  )
}
