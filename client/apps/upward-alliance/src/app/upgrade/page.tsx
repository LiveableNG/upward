'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Sparkles, ShieldCheck, CheckCircle2, ArrowRight } from 'lucide-react';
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
  const { profile, identitySource, refreshAuth } = useAllianceAuth();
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
      toast.success('Your account now has full Upward PM access!');
      setUpgradedPmUrl(res.data?.pmAppUrl || process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to upgrade account right now');
    }
  };

  if (identitySource === 'UPWARD_PM' && !upgradedPmUrl) {
    const pmUrl = process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002';
    return (
      <div className="alliance-page" style={{ maxWidth: 640 }}>
        <div className="alliance-card" style={{ padding: 28, textAlign: 'center' }}>
          <CheckCircle2 size={32} color="var(--forest)" style={{ margin: '0 auto 12px' }} />
          <h1 className="page-title" style={{ fontSize: 22 }}>You Already Have Upward PM Access</h1>
          <p className="page-subtitle" style={{ marginBottom: 20 }}>
            You can manage properties, tenants, documents, and rent collection directly in Upward PM.
          </p>
          <a href={pmUrl} className="btn btn--primary" style={{ textDecoration: 'none' }}>
            <span>Open Upward PM</span>
            <ArrowRight size={15} />
          </a>
        </div>
      </div>
    );
  }

  if (upgradedPmUrl) {
    return (
      <div className="alliance-page" style={{ maxWidth: 640 }}>
        <div className="alliance-card" style={{ padding: 28, textAlign: 'center' }}>
          <CheckCircle2 size={36} color="var(--forest)" style={{ margin: '0 auto 12px' }} />
          <h1 className="page-title" style={{ fontSize: 22 }}>Welcome to Upward PM!</h1>
          <p className="page-subtitle" style={{ marginBottom: 22 }}>
            Your password is set and your full Upward PM workspace is ready. You can now sign into
            Upward PM with <strong>{profile?.email}</strong>.
            {isSubAgent &&
              ' Your Upward Alliance sub-agent status under your supervising Principal remains unchanged.'}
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
    <div className="alliance-page" style={{ maxWidth: 640 }}>
      <div className="page-header">
        <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={22} color="var(--forest)" />
          <span>Upgrade to Upward PM</span>
        </h1>
        <p className="page-subtitle">
          Unlock full property management — manage your own properties, tenants, rent collection,
          receipts, and documents — while keeping your existing Upward Alliance account.
        </p>
      </div>

      {isSubAgent && (
        <div
          className="alliance-card"
          style={{
            padding: '14px 18px',
            marginBottom: 20,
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
            <strong>Supervision Preserved:</strong> Upgrading unlocks Upward PM for managing your
            own portfolio, while your Upward Alliance profile stays under your supervising Principal
            unless promoted by an Upward Admin.
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="alliance-card"
        style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <div>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
            Agency / Business Name (optional)
          </label>
          <input
            type="text"
            placeholder="e.g., Prime Estates Ltd"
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
    </div>
  );
}
