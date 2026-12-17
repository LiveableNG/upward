'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Save,
  Building2,
  ShieldCheck,
  Clock,
  Landmark,
  ExternalLink,
  Loader2,
  CheckCircle2,
  ArrowUpRight,
  Users,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useToast, UpwardLogo } from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';
import { useAllianceProfile, useUpdateAllianceProfile } from '@/features/alliance/hooks/useAlliance';

const profileSchema = z.object({
  pmTitle: z.string().max(120, 'Title must be 120 characters or fewer').optional(),
  bio: z.string().max(1000, 'Bio must be 1000 characters or fewer').optional(),
});

const payoutSchema = z.object({
  bankName: z.string().trim().min(2, 'Enter your bank name').max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN number'),
  accountName: z.string().trim().min(2, 'Enter the account holder name').max(160),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type PayoutFormValues = z.infer<typeof payoutSchema>;

function maskAccountNumber(num: string): string {
  if (num.length <= 4) return num;
  return `${'•'.repeat(num.length - 4)}${num.slice(-4)}`;
}

export default function AllianceSettingsPage() {
  const toast = useToast();
  const { identitySource, profile: authProfile, returnUrl } = useAllianceAuth();
  const { data: profile, isLoading } = useAllianceProfile();
  const updateMutation = useUpdateAllianceProfile();
  const [isRedirectingToPm, setIsRedirectingToPm] = useState(false);

  const effectiveSource = profile?.source ?? identitySource ?? 'UPWARD_PM';
  const isUpwardPm = effectiveSource === 'UPWARD_PM';
  const isGoodTenants = effectiveSource === 'GOOD_TENANTS';
  const isSubAgent = Boolean(profile?.parentProfileId ?? authProfile?.parentProfileId);
  const subAgentStatus = profile?.subAgentStatus ?? authProfile?.subAgentStatus ?? null;
  const verificationStatus = profile?.verificationStatus ?? authProfile?.verificationStatus ?? 'UNVERIFIED';
  const subscriptionTier = profile?.subscriptionTier ?? authProfile?.subscriptionTier ?? null;

  const displayName =
    profile?.companyName ||
    profile?.displayName ||
    authProfile?.companyName ||
    authProfile?.displayName ||
    'Alliance Member';
  const email = profile?.email || authProfile?.email || '';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'A';

  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    formState: { errors: profileErrors, isDirty: isProfileDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      pmTitle: '',
      bio: '',
    },
  });

  const {
    register: registerPayout,
    handleSubmit: handlePayoutSubmit,
    reset: resetPayout,
    formState: { errors: payoutErrors, isDirty: isPayoutDirty },
  } = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutSchema),
    defaultValues: {
      bankName: '',
      accountNumber: '',
      accountName: '',
    },
  });

  useEffect(() => {
    if (profile) {
      resetProfile({
        pmTitle: profile.pmTitle || '',
        bio: profile.bio || '',
      });
      if (profile.payoutAccount) {
        resetPayout({
          bankName: profile.payoutAccount.bankName || '',
          accountNumber: profile.payoutAccount.accountNumber || '',
          accountName: profile.payoutAccount.accountName || '',
        });
      }
    }
  }, [profile, resetProfile, resetPayout]);

  const onSaveProfile = async (values: ProfileFormValues) => {
    try {
      await updateMutation.mutateAsync({
        pmTitle: values.pmTitle?.trim() || undefined,
        bio: values.bio?.trim() || undefined,
      });
      toast.success('Alliance profile updated');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile');
    }
  };

  const onSavePayout = async (values: PayoutFormValues) => {
    try {
      await updateMutation.mutateAsync({
        bankName: values.bankName.trim(),
        accountNumber: values.accountNumber.trim(),
        accountName: values.accountName.trim(),
      });
      toast.success('Commission payout account saved');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save payout account');
    }
  };

  const handleRedirectToUpwardPmSettings = () => {
    setIsRedirectingToPm(true);
    const base =
      process.env.NEXT_PUBLIC_UPWARD_PM_URL ||
      (returnUrl && !returnUrl.includes('goodtenants.io') ? returnUrl : 'http://localhost:3002');
    const targetUrl = `${base.replace(/\/+$/, '')}/settings?tab=payment`;
    window.setTimeout(() => {
      window.location.href = targetUrl;
    }, 350);
  };

  const renderRoleBadge = () => {
    if (isUpwardPm) {
      return (
        <>
          <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
            <ShieldCheck size={12} />
            Upward PM Partner
          </span>
          {subscriptionTier === 'TIER_3' && (
            <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
              Enterprise
            </span>
          )}
          {subscriptionTier === 'TIER_2' && (
            <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
              Pro
            </span>
          )}
        </>
      );
    }

    if (isGoodTenants) {
      return (
        <span className="alliance-profile__role-pill alliance-profile__role-pill--good-tenants">
          <Building2 size={12} />
          Good Tenants Partner
        </span>
      );
    }

    if (isSubAgent) {
      if (subAgentStatus === 'APPROVED') {
        return (
          <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
            <Users size={12} />
            Sub-Agent • Active
          </span>
        );
      }
      if (subAgentStatus === 'REVOKED') {
        return (
          <span className="alliance-profile__role-pill alliance-profile__role-pill--danger">
            <Users size={12} />
            Sub-Agent • Revoked
          </span>
        );
      }
      return (
        <span className="alliance-profile__role-pill alliance-profile__role-pill--pending">
          <Clock size={12} />
          Sub-Agent • Pending Approval
        </span>
      );
    }

    if (verificationStatus === 'VERIFIED') {
      return (
        <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
          <ShieldCheck size={12} />
          Verified Agent
        </span>
      );
    }

    if (verificationStatus === 'PENDING_VERIFICATION') {
      return (
        <span className="alliance-profile__role-pill alliance-profile__role-pill--pending">
          <Clock size={12} />
          Verification Pending
        </span>
      );
    }

    return (
      <span className="alliance-profile__role-pill alliance-profile__role-pill--neutral">
        Independent Agent • Unverified
      </span>
    );
  };

  const renderConnectionSubtitle = () => {
    const parts: string[] = [];
    if (isUpwardPm) {
      parts.push('Managed via Upward PM');
    } else if (isGoodTenants) {
      parts.push('Connected via Good Tenants');
    } else if (isSubAgent) {
      const principalName =
        profile?.parentProfile?.companyName || profile?.parentProfile?.displayName || 'Principal Agency';
      parts.push(`Supervised by ${principalName}`);
    } else {
      parts.push('Alliance Web Account');
    }

    if (email) {
      parts.push(email);
    }

    return parts.join(' • ');
  };

  const avatarMarkModifier = isUpwardPm
    ? 'alliance-profile__avatar-mark--upward-pm'
    : isGoodTenants
      ? 'alliance-profile__avatar-mark--good-tenants'
      : isSubAgent
        ? subAgentStatus === 'APPROVED'
          ? 'alliance-profile__avatar-mark--sub-agent-approved'
          : 'alliance-profile__avatar-mark--sub-agent'
        : '';

  if (isLoading) {
    return (
      <div className="alliance-page alliance-profile">
        <div className="animate-pulse" style={{ height: 84, borderRadius: 12, background: 'var(--border)', marginBottom: 24 }} />
        <div className="alliance-profile__grid">
          <div className="animate-pulse" style={{ height: 320, borderRadius: 16, background: 'var(--border)' }} />
          <div className="animate-pulse" style={{ height: 320, borderRadius: 16, background: 'var(--border)' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="alliance-page alliance-profile">
      {/* Top Identity Header Strip */}
      <header className="alliance-profile__header">
        <div className="alliance-profile__identity">
          <div className={`alliance-profile__avatar-mark ${avatarMarkModifier}`}>
            {isUpwardPm ? <UpwardLogo size={24} /> : initial}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="alliance-profile__name-row">
              <h1 className="alliance-profile__name">{displayName}</h1>
              {renderRoleBadge()}
            </div>
            <div className="alliance-profile__meta">
              <span>{renderConnectionSubtitle()}</span>
            </div>
            {profile?.qualifications && profile.qualifications.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {profile.qualifications.map((q) => (
                  <span
                    key={q.uuid}
                    className="alliance-profile__role-pill alliance-profile__role-pill--neutral"
                  >
                    {q.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="alliance-profile__header-actions">
          {effectiveSource === 'ALLIANCE_DIRECT' && !isSubAgent && verificationStatus !== 'VERIFIED' && (
            <Link
              href="/verify"
              className="btn btn--secondary btn--sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
            >
              <ShieldCheck size={14} />
              <span>{verificationStatus === 'PENDING_VERIFICATION' ? 'Verification Status' : 'Verify Account'}</span>
            </Link>
          )}
          {effectiveSource === 'ALLIANCE_DIRECT' && (
            <Link
              href="/upgrade"
              className="btn btn--secondary btn--sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
            >
              <Sparkles size={14} />
              <span>Upgrade to Upward PM</span>
              <ArrowUpRight size={13} />
            </Link>
          )}
        </div>
      </header>

      {/* Balanced 2-Column Main Content */}
      <div className="alliance-profile__grid">
        {/* Left Column: Public Alliance Profile */}
        <section className="alliance-profile__panel">
          <div className="alliance-profile__panel-head">
            <div>
              <h2 className="alliance-profile__panel-title">
                <Building2 size={17} />
                <span>{isUpwardPm || isGoodTenants ? 'Agency Profile' : 'Agent Profile'}</span>
              </h2>
              <p className="alliance-profile__panel-desc">
                {isUpwardPm || isGoodTenants
                  ? 'Customize how your agency appears to partner property managers and house hunters.'
                  : 'Customize how your profile appears on shared listings and referral introductions.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit(onSaveProfile)} className="alliance-profile__form">
            <div>
              <label htmlFor="pmTitle" className="alliance-profile__field-label">
                Headline / Role Title
              </label>
              <input
                id="pmTitle"
                type="text"
                placeholder={
                  isUpwardPm || isGoodTenants
                    ? 'e.g., Principal Letting Manager • Victoria Island & Lekki'
                    : 'e.g., Residential Letting Agent • Lekki & Ikoyi'
                }
                className="form-input"
                {...registerProfile('pmTitle')}
              />
              {profileErrors.pmTitle && (
                <p className="alliance-profile__field-error">{profileErrors.pmTitle.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="bio" className="alliance-profile__field-label">
                {isUpwardPm || isGoodTenants ? 'Agency Bio' : 'Bio'}
              </label>
              <textarea
                id="bio"
                rows={5}
                placeholder={
                  isUpwardPm || isGoodTenants
                    ? "Share your agency's focus areas, portfolio strengths, and referral collaboration terms..."
                    : 'Share your coverage areas, property types you specialize in, and how you work with clients...'
                }
                className="form-input"
                {...registerProfile('bio')}
              />
              {profileErrors.bio && (
                <p className="alliance-profile__field-error">{profileErrors.bio.message}</p>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={!isProfileDirty || updateMutation.isPending}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
              >
                <Save size={15} />
                <span>{updateMutation.isPending ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Commission Payout Account */}
        <section className="alliance-profile__panel">
          <div className="alliance-profile__panel-head">
            <div>
              <h2 className="alliance-profile__panel-title">
                <Landmark size={17} />
                <span>Commission Payout Account</span>
              </h2>
              <p className="alliance-profile__panel-desc">
                {isUpwardPm
                  ? 'Synced from your Upward PM settlement settings. Read-only in Alliance.'
                  : 'Bank account where your earned referral commissions will be settled.'}
              </p>
            </div>
            {profile?.payoutAccount && (
              <span className="alliance-profile__role-pill alliance-profile__role-pill--upward-pm">
                <CheckCircle2 size={12} />
                Configured
              </span>
            )}
          </div>

          {isUpwardPm ? (
            <div>
              {profile?.payoutAccount ? (
                <div className="alliance-profile__readonly-list">
                  <div className="alliance-profile__readonly-row">
                    <span className="alliance-profile__readonly-label">Bank Name</span>
                    <span className="alliance-profile__readonly-value">
                      {profile.payoutAccount.bankName}
                    </span>
                  </div>
                  <div className="alliance-profile__readonly-row">
                    <span className="alliance-profile__readonly-label">Account Number</span>
                    <span className="alliance-profile__readonly-value">
                      {maskAccountNumber(profile.payoutAccount.accountNumber)}
                    </span>
                  </div>
                  <div className="alliance-profile__readonly-row">
                    <span className="alliance-profile__readonly-label">Account Name</span>
                    <span className="alliance-profile__readonly-value">
                      {profile.payoutAccount.accountName || '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="alliance-profile__readonly-empty">
                  No settlement bank account is configured yet in your Upward PM workspace. Add one in Upward PM Settings to receive commission payouts.
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                  }}
                >
                  <Lock size={13} />
                  <span>Managed in Upward PM</span>
                </span>

                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={isRedirectingToPm}
                  onClick={handleRedirectToUpwardPmSettings}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  {isRedirectingToPm ? (
                    <>
                      <Loader2 size={15} className="alliance-profile__spin" />
                      <span>Redirecting to Upward PM...</span>
                    </>
                  ) : (
                    <>
                      <span>Edit in Upward PM Settings</span>
                      <ExternalLink size={14} />
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePayoutSubmit(onSavePayout)} className="alliance-profile__form">
              <div>
                <label htmlFor="bankName" className="alliance-profile__field-label">
                  Bank Name
                </label>
                <input
                  id="bankName"
                  type="text"
                  placeholder="e.g., GTBank, Access Bank, Zenith Bank"
                  className="form-input"
                  {...registerPayout('bankName')}
                />
                {payoutErrors.bankName && (
                  <p className="alliance-profile__field-error">{payoutErrors.bankName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="accountNumber" className="alliance-profile__field-label">
                  Account Number (10-digit NUBAN)
                </label>
                <input
                  id="accountNumber"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="0123456789"
                  className="form-input"
                  {...registerPayout('accountNumber')}
                />
                {payoutErrors.accountNumber && (
                  <p className="alliance-profile__field-error">
                    {payoutErrors.accountNumber.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="accountName" className="alliance-profile__field-label">
                  Account Name
                </label>
                <input
                  id="accountName"
                  type="text"
                  placeholder="Account holder full name or business name"
                  className="form-input"
                  {...registerPayout('accountName')}
                />
                {payoutErrors.accountName && (
                  <p className="alliance-profile__field-error">
                    {payoutErrors.accountName.message}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!isPayoutDirty || updateMutation.isPending}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  <Save size={15} />
                  <span>
                    {updateMutation.isPending
                      ? 'Saving...'
                      : profile?.payoutAccount
                        ? 'Update Payout Account'
                        : 'Save Payout Account'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
