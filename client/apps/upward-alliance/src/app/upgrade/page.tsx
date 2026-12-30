'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

const upgradeSchema = z
  .object({
    businessName: z.string().max(150).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type UpgradeFormValues = z.infer<typeof upgradeSchema>;

const LITE_FEATURES = [
  'Browse Discover partner listings',
  '1-click referral links and WhatsApp sharing',
  'Lead tracking and commission ledger',
];

const FULL_FEATURES = [
  'Everything in Lite',
  'Publish single and multi-unit listings',
  'Attach tenancy contracts and Total Package fees',
  'Manage tenants and renewals in Upward PM',
];

export default function UpgradeToUpwardPmPage() {
  const router = useRouter();
  const toast = useToast();
  const { profile, identitySource, canPublishListings, refreshAuth } = useAllianceAuth();
  const [upgradedPmUrl, setUpgradedPmUrl] = useState<string | null>(null);
  const [isConnectingExisting, setIsConnectingExisting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpgradeFormValues>({
    resolver: zodResolver(upgradeSchema),
    defaultValues: {
      businessName: profile?.companyName || '',
      password: '',
      confirmPassword: '',
    },
  });

  const isSubAgent = Boolean(profile?.parentProfileId);
  const hasExistingPm = Boolean(profile?.hasExistingUpwardPmAccount);

  const handleConnectExistingPm = async () => {
    setIsConnectingExisting(true);
    try {
      const res = await request<{ data: { pmAppUrl: string } }>('/alliance/auth/upgrade-to-pm', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await refreshAuth();
      toast.success('Connected your existing Upward PM account.');
      setUpgradedPmUrl(
        res.data?.pmAppUrl || process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002',
      );
    } catch (err: any) {
      toast.error(err?.message || 'Unable to connect your Upward PM account');
    } finally {
      setIsConnectingExisting(false);
    }
  };

  const onSubmit = async (values: UpgradeFormValues) => {
    try {
      const res = await request<{ data: { pmAppUrl: string } }>('/alliance/auth/upgrade-to-pm', {
        method: 'POST',
        body: JSON.stringify({
          password: values.password,
          businessName: values.businessName?.trim() || undefined,
        }),
      });
      await refreshAuth();
      toast.success('Your account now has full Upward PM access.');
      setUpgradedPmUrl(
        res.data?.pmAppUrl || process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002',
      );
    } catch (err: any) {
      toast.error(err?.message || 'Unable to upgrade account right now');
    }
  };

  if (upgradedPmUrl) {
    return (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="ds-sheet" style={{ padding: '40px 32px', textAlign: 'center' }}>
          <CheckCircle2 size={36} color="var(--forest)" style={{ margin: '0 auto 14px' }} />
          <h1 style={{ fontSize: 21, fontWeight: 700, margin: '0 0 8px', color: 'var(--text)' }}>
            Upward PM is ready
          </h1>
          <p
            style={{
              fontSize: 13.5,
              color: 'var(--text-secondary)',
              margin: '0 auto 24px',
              maxWidth: 420,
              lineHeight: 1.55,
            }}
          >
            Sign in to Upward PM with <strong>{profile?.email}</strong> to manage your properties,
            tenants, and renewals.
            {isSubAgent ? ' Your team access remains active.' : ''}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href={upgradedPmUrl}
              className="btn btn--primary"
              style={{
                height: 38,
                padding: '0 18px',
                fontSize: 13,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>Open Upward PM</span>
              <ArrowRight size={14} />
            </a>
            <button
              type="button"
              className="ds-neutral-btn"
              onClick={() => router.push('/listings/new')}
            >
              Create a listing
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      {/* Clean Unclipped Header */}
      <header className="ds-page-header" style={{ marginBottom: 20 }}>
        <div>
          <Link
            href="/discover"
            className="alliance-marketplace-back-btn"
            style={{ padding: '0 0 4px', fontSize: 12.5 }}
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </Link>
          <h1 className="ds-page-title">Alliance Packages</h1>
          <p className="ds-page-sub">
            Refer listings in Lite, or unlock Full to publish listings and manage tenants in Upward PM.
          </p>
        </div>
      </header>

      {/* Single Calm Sheet */}
      <div className="ds-sheet">
        {/* Section 1: Flat Hairline-Divided Plan Comparison */}
        <section className="ds-section">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 28,
            }}
          >
            {/* Lite Column */}
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--text)' }}>
                  Lite
                </h2>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  {!canPublishListings ? 'Current' : 'Free'}
                </span>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 14px' }}>
                Focused view for referring clients and earning commissions.
              </p>
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                }}
              >
                {LITE_FEATURES.map((item) => (
                  <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <Check size={14} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: 3 }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Full Column */}
            <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: 24 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--text)' }}>
                  Full + Upward PM
                </h2>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: canPublishListings ? 'var(--forest)' : 'var(--text-muted)',
                  }}
                >
                  {identitySource === 'UPWARD_PM' ? 'Active' : canPublishListings ? 'Ready' : 'Locked'}
                </span>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 14px' }}>
                Publish your own units, collect rent, and manage tenants.
              </p>
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                  fontSize: 13,
                  color: 'var(--text)',
                }}
              >
                {FULL_FEATURES.map((item) => (
                  <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <Check size={14} color="var(--forest)" style={{ flexShrink: 0, marginTop: 3 }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Action / Activation */}
        <section className="ds-section">
          {identitySource === 'UPWARD_PM' ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
                  Upward PM is active on this account
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  Manage your properties, tenants, documents, and rent renewals in Upward PM.
                </div>
              </div>
              <a
                href={process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002'}
                className="btn btn--primary"
                style={{
                  height: 38,
                  padding: '0 18px',
                  fontSize: 13,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>Open Upward PM</span>
                <ArrowRight size={14} />
              </a>
            </div>
          ) : !canPublishListings ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, maxWidth: 460 }}>
                <ShieldCheck size={18} color="var(--forest)" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
                    Verify your account to unlock Full
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    Verify with your NIESV number or join a Principal agency to start publishing listings.
                  </div>
                </div>
              </div>
              <Link
                href="/verify"
                className="btn btn--primary"
                style={{
                  height: 38,
                  padding: '0 18px',
                  fontSize: 13,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>Verify account</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          ) : hasExistingPm ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
                  Connect your existing Upward PM account
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  We found an Upward PM account for <strong>{profile?.email}</strong>. Link it with one click (no new account or password change).
                </div>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                disabled={isConnectingExisting}
                onClick={() => void handleConnectExistingPm()}
                style={{
                  height: 38,
                  padding: '0 18px',
                  fontSize: 13,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {isConnectingExisting ? (
                  <>
                    <Loader2 size={14} className="alliance-settings__spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <span>Connect Upward PM</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 460 }}
            >
              <div>
                <h2 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 4px', color: 'var(--text)' }}>
                  Set your Upward PM password
                </h2>
                <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
                  Sign in to Upward PM with <strong>{profile?.email}</strong> to manage your tenants
                  and renewals.
                  {isSubAgent ? ' Your agency team access stays active.' : ''}
                </p>
              </div>

              <div className="ds-field">
                <label className="ds-label">
                  Agency / Business Name{' '}
                  <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Prime Estates Ltd"
                  className="form-input"
                  {...register('businessName')}
                />
                {errors.businessName && (
                  <p style={{ color: 'var(--error)', fontSize: 12, margin: '4px 0 0' }}>
                    {errors.businessName.message}
                  </p>
                )}
              </div>

              <div className="ds-field">
                <label className="ds-label">Password *</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="form-input"
                    style={{ paddingRight: 40 }}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      padding: 2,
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && (
                  <p style={{ color: 'var(--error)', fontSize: 12, margin: '4px 0 0' }}>
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="ds-field">
                <label className="ds-label">Confirm Password *</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    className="form-input"
                    style={{ paddingRight: 40 }}
                    {...register('confirmPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      padding: 2,
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                    }}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p style={{ color: 'var(--error)', fontSize: 12, margin: '4px 0 0' }}>
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <div style={{ paddingTop: 4 }}>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={isSubmitting}
                  style={{ height: 38, padding: '0 20px', fontSize: 13 }}
                >
                  {isSubmitting ? 'Activating...' : 'Activate Upward PM'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
