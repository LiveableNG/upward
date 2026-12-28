'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, ShieldCheck, CheckCircle2, ArrowRight, Check } from 'lucide-react';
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

export default function UpgradeToUpwardPmPage() {
  const router = useRouter();
  const toast = useToast();
  const { profile, identitySource, canPublishListings, refreshAuth } = useAllianceAuth();
  const [upgradedPmUrl, setUpgradedPmUrl] = useState<string | null>(null);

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
      <div className="alliance-page" style={{ maxWidth: 640 }}>
        <div className="alliance-card" style={{ padding: 28, textAlign: 'center' }}>
          <CheckCircle2 size={36} color="var(--forest)" style={{ margin: '0 auto 12px' }} />
          <h1 className="page-title" style={{ fontSize: 22 }}>Welcome to Upward PM</h1>
          <p className="page-subtitle" style={{ marginBottom: 22 }}>
            Your password is set and your full Upward PM workspace is ready. You can now sign into
            Upward PM with <strong>{profile?.email}</strong>.
            {isSubAgent &&
              ' Your Upward Alliance team link remains preserved.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href={upgradedPmUrl} className="btn btn--primary" style={{ textDecoration: 'none' }}>
              <span>Go to Upward PM</span>
              <ArrowRight size={15} />
            </a>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => router.push('/discover')}
            >
              Stay in Upward Alliance
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="alliance-page" style={{ maxWidth: 780 }}>
      <div className="page-header">
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Building2 size={22} color="var(--forest)" />
          <span>Choose Your Alliance Package</span>
        </h1>
        <p className="page-subtitle">
          Start free with Lite mode to refer and earn, or unlock Full mode to publish listings,
          attach tenancy contracts, and manage your team.
        </p>
      </div>

      {/* Lite vs. Full Package Comparison */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div
          className="alliance-card"
          style={{
            padding: 20,
            border: !canPublishListings
              ? '1.5px solid var(--forest)'
              : '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Lite Package</h2>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {!canPublishListings ? 'Current Plan' : 'Free'}
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0 }}>
            Refer & Earn mode with a clean, distraction-free workspace.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            {[
              'Browse Discover partner inventory',
              '1-click referral link copy and WhatsApp sharing',
              'Track your referred leads and deal progress',
              'Automatic commission ledger and payout bank settings',
            ].map((item) => (
              <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <Check size={15} color="var(--forest)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          className="alliance-card"
          style={{
            padding: 20,
            border: canPublishListings
              ? '1.5px solid var(--forest)'
              : '1px solid var(--border)',
            background: 'var(--forest-faint)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Full Package</h2>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                background: '#ffffff',
                border: '1px solid rgba(22, 101, 52, 0.25)',
                color: 'var(--forest)',
              }}
            >
              {canPublishListings ? 'Active' : 'Unlock Publishing'}
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0 }}>
            Full Multi-Listing & Portfolio mode for principals and verified agents.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            {[
              'Everything in Lite Package',
              'Publish single and multi-unit listings',
              'Upfront Total Package fees and Stage-1 contracts',
              'Team, sub-agents, and direct settlement accounts',
            ].map((item) => (
              <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <Check size={15} color="var(--forest)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {!canPublishListings && (
        <div
          className="alliance-card"
          style={{
            padding: 20,
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, maxWidth: 480 }}>
            <ShieldCheck size={20} color="var(--forest)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong style={{ fontSize: 14, display: 'block', marginBottom: 4 }}>
                Verify your account to unlock Full publishing
              </strong>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Submit your NIESV number or join a pre-vetted company. Once verified, you can
                publish listings under your own entity with zero data loss.
              </span>
            </div>
          </div>
          <Link
            href="/verify"
            className="btn btn--primary"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <span>Verify Account</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      )}

      {identitySource === 'UPWARD_PM' ? (
        <div className="alliance-card" style={{ padding: 24, textAlign: 'center' }}>
          <CheckCircle2 size={28} color="var(--forest)" style={{ margin: '0 auto 10px' }} />
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 6px' }}>
            You Already Have Upward PM Access
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
            Manage your properties, tenants, documents, and rent collection directly in Upward PM.
          </p>
          <a
            href={process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002'}
            className="btn btn--primary"
            style={{ textDecoration: 'none' }}
          >
            <span>Open Upward PM</span>
            <ArrowRight size={15} />
          </a>
        </div>
      ) : (
        <>
          {isSubAgent && (
            <div
              className="alliance-card"
              style={{
                padding: '14px 18px',
                marginBottom: 16,
                background: 'var(--forest-faint)',
                border: '1px solid rgba(22, 101, 52, 0.2)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                fontSize: 13,
                color: 'var(--forest)',
              }}
            >
              <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                <strong>Independent Publishing:</strong> Once verified, you can publish listings
                under your own entity while keeping access to your agency team listings.
              </span>
            </div>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="alliance-card"
            style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>
                Upgrade to Full Upward PM
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0 }}>
                Set a password to also manage properties, tenants, rent collection, and receipts in
                Upward PM using <strong>{profile?.email}</strong>.
              </p>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Agency / Business Name (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Prime Estates Ltd"
                className="form-input"
                {...register('businessName')}
              />
              {errors.businessName && (
                <p style={{ color: 'var(--error)', fontSize: 12, marginTop: 4 }}>
                  {errors.businessName.message}
                </p>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Set Password for Upward PM *
              </label>
              <input
                type="password"
                placeholder="At least 8 characters"
                className="form-input"
                {...register('password')}
              />
              {errors.password && (
                <p style={{ color: 'var(--error)', fontSize: 12, marginTop: 4 }}>
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Confirm Password *
              </label>
              <input
                type="password"
                placeholder="Re-enter your password"
                className="form-input"
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p style={{ color: 'var(--error)', fontSize: 12, marginTop: 4 }}>
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
              <button type="submit" className="btn btn--primary" disabled={isSubmitting}>
                {isSubmitting ? 'Upgrading Account...' : 'Activate Upward PM Access'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
