'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MessageSquare, CheckCircle2, Send, ArrowRight, ShieldCheck } from 'lucide-react';
import { submitInquiry } from '@/lib/alliance';

interface WebGuestInterestBoxProps {
  listingUuid: string;
  referralToken?: string;
  referringPmName?: string | null;
  initialName?: string;
  initialEmail?: string;
  paySignupUrl: string;
  payLoginUrl: string;
}

export function WebGuestInterestBox({
  listingUuid,
  referralToken,
  referringPmName,
  initialName = '',
  initialEmail = '',
  paySignupUrl,
  payLoginUrl,
}: WebGuestInterestBoxProps) {
  const [expanded, setExpanded] = useState(false);
  const [clientName, setClientName] = useState(initialName);
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState(initialEmail);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!clientPhone.trim() && !clientEmail.trim()) {
      setError('Please enter your WhatsApp/phone number or email.');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitInquiry(listingUuid, {
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        clientEmail: clientEmail.trim() || undefined,
        message: message.trim() || undefined,
        referralToken: referralToken || undefined,
      });
      setSubmitted(true);
    } catch (err: any) {
      setError(err?.message || 'Unable to send your request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    const extra = new URLSearchParams();
    if (clientName.trim()) extra.set('name', clientName.trim());
    if (clientEmail.trim()) extra.set('email', clientEmail.trim());
    const sep = paySignupUrl.includes('?') ? '&' : '?';
    const dynamicSignupUrl = extra.toString()
      ? `${paySignupUrl}${sep}${extra.toString()}`
      : paySignupUrl;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            color: '#065f46',
            fontSize: 13,
            lineHeight: 1.45,
          }}
        >
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Interest sent.</strong> The property manager will contact you shortly.
            {referringPmName ? ` Your referral from ${referringPmName} is linked.` : ''}
          </div>
        </div>

        <Link
          href={dynamicSignupUrl}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            background: '#d97757',
            color: '#fff',
            padding: '12px 18px',
            borderRadius: 12,
            fontSize: 13.5,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          <span>Create Free Upward Pay Account</span>
          <ArrowRight size={15} />
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 10,
          background: '#faf9f5',
          border: '1px solid rgba(20, 20, 19, 0.08)',
          fontSize: 12,
          color: '#685c49',
          lineHeight: 1.45,
        }}
      >
        No hidden agent fees. Standard move-in charges are shared clearly before you sign or pay.
      </div>

      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            background: '#d97757',
            color: '#fff',
            padding: '14px 20px',
            borderRadius: 14,
            border: 'none',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            width: '100%',
          }}
        >
          <MessageSquare size={16} />
          <span>I&apos;m Interested</span>
        </button>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {error && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}

          <input
            type="text"
            required
            placeholder="Your full name"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(20, 20, 19, 0.16)',
              fontSize: 13,
              background: '#fff',
              color: '#141413',
              boxSizing: 'border-box',
            }}
          />

          <input
            type="tel"
            placeholder="WhatsApp / phone number"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(20, 20, 19, 0.16)',
              fontSize: 13,
              background: '#fff',
              color: '#141413',
              boxSizing: 'border-box',
            }}
          />

          <input
            type="email"
            placeholder="Email address (optional if phone given)"
            value={clientEmail}
            onChange={(e) => setClientEmail(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid rgba(20, 20, 19, 0.16)',
              fontSize: 13,
              background: '#fff',
              color: '#141413',
              boxSizing: 'border-box',
            }}
          />

          <textarea
            rows={2}
            placeholder="Quick note (optional)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid rgba(20, 20, 19, 0.16)',
              fontSize: 13,
              background: '#fff',
              color: '#141413',
              resize: 'vertical',
              boxSizing: 'border-box',
            }}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: '#d97757',
              color: '#fff',
              padding: '12px 18px',
              borderRadius: 12,
              border: 'none',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            <Send size={14} />
            <span>{isSubmitting ? 'Sending...' : 'Send Interest'}</span>
          </button>
        </form>
      )}

      <div style={{ textAlign: 'center', fontSize: 12, color: '#685c49', marginTop: 2 }}>
        No sign-in required.{' '}
        <Link href={payLoginUrl} style={{ color: '#141413', fontWeight: 600, textDecoration: 'underline' }}>
          Sign in
        </Link>{' '}
        or{' '}
        <Link href={paySignupUrl} style={{ color: '#141413', fontWeight: 600, textDecoration: 'underline' }}>
          sign up
        </Link>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 12,
          color: '#685c49',
          justifyContent: 'center',
          paddingTop: 6,
          borderTop: '1px solid rgba(20, 20, 19, 0.06)',
        }}
      >
        <ShieldCheck size={14} color="#d97757" />
        <span>Protected Upward Alliance Listing</span>
      </div>
    </div>
  );
}
