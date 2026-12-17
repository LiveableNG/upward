'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail, KeyRound, ArrowRight, CheckCircle2 } from 'lucide-react';
import { UpwardLogo, useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

function LoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { refreshAuth } = useAllianceAuth();

  const nextPath = searchParams.get('next');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Please enter your email address');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await request<{ data: { sent: boolean; devCode?: string } }>(
        '/alliance/auth/request-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            name: name.trim() || undefined,
            phone: phone.trim() || undefined,
          }),
        },
      );
      setDevCodeHint(res.data?.devCode || null);
      setStep('otp');
      toast.success('6-digit sign-in code sent to your email');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send sign-in code');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6) {
      toast.error('Please enter the 6-digit code');
      return;
    }

    setIsSubmitting(true);
    try {
      await request('/alliance/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      await refreshAuth();
      toast.success('Signed in to Upward Alliance');
      const safeNext = nextPath && nextPath.startsWith('/') ? nextPath : '/discover';
      router.replace(safeNext);
    } catch (err: any) {
      toast.error(err?.message || 'Invalid or expired code');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="alliance-shell__unauth">
      <div className="alliance-shell__unauth-card" style={{ textAlign: 'left', maxWidth: 440 }}>
        <div className="alliance-shell__brand alliance-shell__brand--centered">
          <UpwardLogo size={30} color="var(--forest)" />
          <span className="alliance-shell__badge">Alliance</span>
        </div>

        <h1 style={{ textAlign: 'center', marginBottom: 8 }}>
          {step === 'email' ? 'Quick Web Sign-In' : 'Enter Verification Code'}
        </h1>
        <p style={{ textAlign: 'center', marginBottom: 20 }}>
          {step === 'email'
            ? 'Sign in with minimal info — no app download required to view shared listings.'
            : `We sent a 6-digit code to ${email}`}
        </p>

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Work Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="agent@agency.com"
                className="form-input"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Full Name (for first-time sign-in)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Biodun Odeleye"
                className="form-input"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Phone Number (optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 801 234 5678"
                className="form-input"
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={isSubmitting}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 }}
            >
              <Mail size={16} />
              <span>{isSubmitting ? 'Sending Code...' : 'Continue with Email Code'}</span>
              <ArrowRight size={15} />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {devCodeHint && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  fontSize: 13,
                  color: '#065f46',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <CheckCircle2 size={16} />
                <span>
                  Dev mode OTP: <strong>{devCodeHint}</strong>
                </span>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                6-Digit Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="form-input"
                style={{ fontSize: 20, letterSpacing: '0.25em', textAlign: 'center' }}
              />
            </div>

            <button
              type="submit"
              className="btn btn--primary"
              disabled={isSubmitting}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <KeyRound size={16} />
              <span>{isSubmitting ? 'Verifying...' : 'Verify & Continue'}</span>
            </button>

            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setStep('email')}
              style={{ fontSize: 13 }}
            >
              Use a different email
            </button>
          </form>
        )}

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
          Already using Upward PM or Good Tenants?{' '}
          <Link href="/" style={{ color: 'var(--forest)', fontWeight: 600 }}>
            Launch via SSO
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AllianceLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="alliance-shell__loading">
          <div className="alliance-shell__spinner" />
          <p>Loading sign-in...</p>
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
