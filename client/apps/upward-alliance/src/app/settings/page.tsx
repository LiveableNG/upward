'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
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
  Sparkles,
} from 'lucide-react';
import {
  DataTable,
  type Column,
  FormSelect,
  type SelectOption,
  useToast,
  UpwardLogo,
} from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';
import {
  useAllianceProfile,
  useUpdateAllianceProfile,
  useAllianceBanks,
} from '@/features/alliance/hooks/useAlliance';
import { verifyAllianceBankAccount } from '@/features/alliance/services/allianceService';
import type { AllianceSettlementAccount } from '@/features/alliance/types/alliance.types';

const profileSchema = z.object({
  pmTitle: z.string().max(120, 'Title must be 120 characters or fewer').optional(),
  bio: z.string().max(1000, 'Bio must be 1000 characters or fewer').optional(),
});

const payoutSchema = z.object({
  bankCode: z.string().trim().min(1, 'Please select a bank'),
  bankName: z.string().trim().min(1, 'Please select a bank').max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN number'),
  accountName: z.string().trim().min(2, 'Verify your account number to resolve the account name').max(160),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type PayoutFormValues = z.infer<typeof payoutSchema>;
type SettingsTab = 'profile' | 'payment';

function maskAccountNumber(num: string): string {
  if (!num) return '••••';
  if (num.length <= 4) return num;
  return `•••• ${num.slice(-4)}`;
}

function AllianceSettingsContent() {
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { identitySource, profile: authProfile, returnUrl } = useAllianceAuth();
  const { data: profile, isLoading } = useAllianceProfile();
  const updateMutation = useUpdateAllianceProfile();
  const [isRedirectingToPm, setIsRedirectingToPm] = useState(false);

  const activeTab: SettingsTab = searchParams.get('tab') === 'payment' ? 'payment' : 'profile';

  const setTab = (tab: SettingsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`/settings?${params.toString()}`);
  };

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
    defaultValues: { pmTitle: '', bio: '' },
  });

  const {
    register: registerPayout,
    handleSubmit: handlePayoutSubmit,
    reset: resetPayout,
    setValue: setPayoutValue,
    control: payoutControl,
    formState: { errors: payoutErrors, isDirty: isPayoutDirty },
  } = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutSchema),
    defaultValues: { bankCode: '', bankName: '', accountNumber: '', accountName: '' },
  });

  const { data: banks = [], isLoading: isLoadingBanks } = useAllianceBanks(!isUpwardPm);
  const [isVerifyingBank, setIsVerifyingBank] = useState(false);
  const [bankVerifyError, setBankVerifyError] = useState<string | null>(null);
  const [isAccountVerified, setIsAccountVerified] = useState(false);

  const selectedBankCode = useWatch({ control: payoutControl, name: 'bankCode' });
  const watchedAccountNumber = useWatch({ control: payoutControl, name: 'accountNumber' });
  const watchedAccountName = useWatch({ control: payoutControl, name: 'accountName' });

  const bankOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const result: SelectOption[] = [];
    for (const bank of banks) {
      if (!bank.code || seen.has(bank.code)) continue;
      seen.add(bank.code);
      result.push({ label: bank.name, value: bank.code });
    }
    return result;
  }, [banks]);

  useEffect(() => {
    if (profile) {
      resetProfile({
        pmTitle: profile.pmTitle || '',
        bio: profile.bio || '',
      });
      if (profile.payoutAccount) {
        resetPayout({
          bankCode: profile.payoutAccount.bankCode || '',
          bankName: profile.payoutAccount.bankName || '',
          accountNumber: profile.payoutAccount.accountNumber || '',
          accountName: profile.payoutAccount.accountName || '',
        });
        setIsAccountVerified(
          Boolean(profile.payoutAccount.bankCode && profile.payoutAccount.accountName),
        );
      }
    }
  }, [profile, resetProfile, resetPayout]);

  // Auto-resolve account name via Paystack when bank + 10-digit NUBAN are entered
  useEffect(() => {
    if (isUpwardPm) return;
    if (!isPayoutDirty) return;
    if (!selectedBankCode || !/^\d{10}$/.test(watchedAccountNumber || '')) {
      setIsAccountVerified(false);
      setBankVerifyError(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsVerifyingBank(true);
      setBankVerifyError(null);
      try {
        const res = await verifyAllianceBankAccount(watchedAccountNumber, selectedBankCode);
        if (cancelled) return;
        const resolvedName = res.account_name || res.accountName;
        if (resolvedName) {
          setPayoutValue('accountName', resolvedName, { shouldValidate: true, shouldDirty: true });
          setIsAccountVerified(true);
        } else {
          setPayoutValue('accountName', '', { shouldDirty: true });
          setIsAccountVerified(false);
          setBankVerifyError('Could not resolve account name. Please check the account number and bank.');
        }
      } catch (err: any) {
        if (cancelled) return;
        setPayoutValue('accountName', '', { shouldDirty: true });
        setIsAccountVerified(false);
        setBankVerifyError(err?.message || 'Unable to verify bank account details.');
      } finally {
        if (!cancelled) setIsVerifyingBank(false);
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isUpwardPm, isPayoutDirty, selectedBankCode, watchedAccountNumber, setPayoutValue]);

  const handleBankSelect = (code: string) => {
    const bank = banks.find((b) => b.code === code);
    setPayoutValue('bankCode', code, { shouldValidate: true, shouldDirty: true });
    setPayoutValue('bankName', bank?.name || '', { shouldValidate: true, shouldDirty: true });
    setPayoutValue('accountName', '', { shouldDirty: true });
    setIsAccountVerified(false);
    setBankVerifyError(null);
  };

  const onSaveProfile = async (values: ProfileFormValues) => {
    try {
      await updateMutation.mutateAsync({
        pmTitle: values.pmTitle?.trim() || undefined,
        bio: values.bio?.trim() || undefined,
      });
      toast.success('Profile updated');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile');
    }
  };

  const onSavePayout = async (values: PayoutFormValues) => {
    try {
      await updateMutation.mutateAsync({
        bankCode: values.bankCode.trim(),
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

  // Build settlement accounts list for Upward PM (prefer full list, fall back to single legacy payoutAccount)
  const upmSettlementAccounts = useMemo<AllianceSettlementAccount[]>(() => {
    if (profile?.settlementAccounts && profile.settlementAccounts.length > 0) {
      return profile.settlementAccounts;
    }
    if (profile?.payoutAccount) {
      return [
        {
          uuid: 'primary-legacy',
          bankName: profile.payoutAccount.bankName,
          bankCode: profile.payoutAccount.bankCode,
          accountNumber: profile.payoutAccount.accountNumber,
          accountName: profile.payoutAccount.accountName,
          title: null,
          isPrimary: true,
          assignedPropertiesCount: 0,
        },
      ];
    }
    return [];
  }, [profile]);

  const settlementColumns = useMemo<Column<AllianceSettlementAccount>[]>(
    () => [
      {
        header: 'BANK & ACCOUNT',
        render: (acc) => (
          <div className="alliance-settings__bank-cell">
            <div className="alliance-settings__bank-icon">
              <Landmark size={17} />
            </div>
            <div>
              <div className="alliance-settings__bank-title-row">
                <span className="alliance-settings__bank-name">{acc.bankName}</span>
                {acc.title && (
                  <span className="alliance-settings__pill alliance-settings__pill--tag">
                    {acc.title}
                  </span>
                )}
              </div>
              <div className="alliance-settings__bank-sub">
                {maskAccountNumber(acc.accountNumber)}
                {acc.accountName ? ` • ${acc.accountName.toUpperCase()}` : ''}
              </div>
            </div>
          </div>
        ),
      },
      {
        header: 'STATUS & ROLE',
        render: (acc) =>
          acc.isPrimary ? (
            <div>
              <span className="alliance-settings__pill alliance-settings__pill--forest">
                <CheckCircle2 size={12} />
                Default Bank Account
              </span>
              <div className="alliance-settings__bank-sub" style={{ marginTop: 4 }}>
                Receives unassigned rent &amp; commission payouts
              </div>
            </div>
          ) : (
            <span className="alliance-settings__pill alliance-settings__pill--neutral">
              Additional Payout Account
            </span>
          ),
      },
      {
        header: 'ASSIGNED PROPERTIES',
        render: (acc) => (
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {acc.assignedPropertiesCount > 0
              ? `${acc.assignedPropertiesCount} ${acc.assignedPropertiesCount === 1 ? 'property' : 'properties'}${acc.isPrimary ? ' (Default Account)' : ''}`
              : acc.isPrimary
                ? 'Default Account'
                : 'None (Configured via Split Rules)'}
          </span>
        ),
      },
    ],
    [],
  );

  const renderRoleBadge = () => {
    if (isUpwardPm) {
      return (
        <>
          <span className="alliance-settings__pill alliance-settings__pill--forest">
            <ShieldCheck size={12} />
            Upward PM Partner
          </span>
          {subscriptionTier === 'TIER_3' && (
            <span className="alliance-settings__pill alliance-settings__pill--forest">
              Enterprise
            </span>
          )}
          {subscriptionTier === 'TIER_2' && (
            <span className="alliance-settings__pill alliance-settings__pill--forest">Pro</span>
          )}
        </>
      );
    }

    if (isGoodTenants) {
      return (
        <span className="alliance-settings__pill alliance-settings__pill--blue">
          <Building2 size={12} />
          Good Tenants Partner
        </span>
      );
    }

    if (isSubAgent) {
      if (subAgentStatus === 'APPROVED') {
        return (
          <span className="alliance-settings__pill alliance-settings__pill--forest">
            <Users size={12} />
            Sub-Agent • Active
          </span>
        );
      }
      if (subAgentStatus === 'REVOKED') {
        return (
          <span className="alliance-settings__pill alliance-settings__pill--danger">
            <Users size={12} />
            Sub-Agent • Revoked
          </span>
        );
      }
      return (
        <span className="alliance-settings__pill alliance-settings__pill--amber">
          <Clock size={12} />
          Sub-Agent • Pending Approval
        </span>
      );
    }

    if (verificationStatus === 'VERIFIED') {
      return (
        <span className="alliance-settings__pill alliance-settings__pill--forest">
          <ShieldCheck size={12} />
          Verified Agent
        </span>
      );
    }

    if (verificationStatus === 'PENDING_VERIFICATION') {
      return (
        <span className="alliance-settings__pill alliance-settings__pill--amber">
          <Clock size={12} />
          Verification Pending
        </span>
      );
    }

    return (
      <span className="alliance-settings__pill alliance-settings__pill--neutral">
        Independent Agent • Unverified
      </span>
    );
  };

  const renderConnectionSubtitle = () => {
    const parts: string[] = [];
    if (isUpwardPm) {
      parts.push('Managed on Upward PM');
    } else if (isGoodTenants) {
      parts.push('Connected via Good Tenants');
    } else if (isSubAgent) {
      const principalName =
        profile?.parentProfile?.companyName ||
        profile?.parentProfile?.displayName ||
        'Principal Agency';
      parts.push(`Supervised by ${principalName}`);
    } else {
      parts.push('Alliance Web Account');
    }

    if (email) parts.push(email);
    return parts.join(' • ');
  };

  const avatarMarkModifier = isUpwardPm
    ? 'alliance-settings__avatar-mark--upward-pm'
    : isGoodTenants
      ? 'alliance-settings__avatar-mark--good-tenants'
      : isSubAgent
        ? subAgentStatus === 'APPROVED'
          ? 'alliance-settings__avatar-mark--sub-agent-approved'
          : 'alliance-settings__avatar-mark--sub-agent'
        : '';

  if (isLoading) {
    return (
      <div className="alliance-settings">
        <div
          className="animate-pulse"
          style={{ height: 64, borderRadius: 12, background: 'var(--border)', marginBottom: 24 }}
        />
        <div
          className="animate-pulse"
          style={{ height: 320, borderRadius: 16, background: 'var(--border)' }}
        />
      </div>
    );
  }

  return (
    <div className="alliance-settings">
      <header className="alliance-settings__header">
        <h1 className="alliance-settings__title">Settings</h1>
        <p className="alliance-settings__subtitle">
          Manage your Alliance profile and commission payout details.
        </p>
      </header>

      <nav className="alliance-settings__nav" aria-label="Settings tabs">
        <button
          type="button"
          className={`alliance-settings__nav-item${activeTab === 'profile' ? ' alliance-settings__nav-item--active' : ''}`}
          onClick={() => setTab('profile')}
        >
          Profile
        </button>
        <button
          type="button"
          className={`alliance-settings__nav-item${activeTab === 'payment' ? ' alliance-settings__nav-item--active' : ''}`}
          onClick={() => setTab('payment')}
        >
          Payment
        </button>
      </nav>

      {activeTab === 'profile' && (
        <section className="alliance-settings__section">
          <div className="alliance-settings__identity-bar">
            <div className="alliance-settings__identity">
              <div className={`alliance-settings__avatar-mark ${avatarMarkModifier}`}>
                {isUpwardPm ? <UpwardLogo size={24} /> : initial}
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="alliance-settings__name-row">
                  <h2 className="alliance-settings__name">{displayName}</h2>
                  {renderRoleBadge()}
                </div>
                <div className="alliance-settings__meta">{renderConnectionSubtitle()}</div>
                {profile?.qualifications && profile.qualifications.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {profile.qualifications.map((q) => (
                      <span
                        key={q.uuid}
                        className="alliance-settings__pill alliance-settings__pill--neutral"
                      >
                        {q.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {effectiveSource === 'ALLIANCE_DIRECT' &&
                !isSubAgent &&
                verificationStatus !== 'VERIFIED' && (
                  <Link
                    href="/verify"
                    className="btn btn--secondary btn--sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      textDecoration: 'none',
                    }}
                  >
                    <ShieldCheck size={14} />
                    <span>
                      {verificationStatus === 'PENDING_VERIFICATION'
                        ? 'Verification Status'
                        : 'Verify Account'}
                    </span>
                  </Link>
                )}
              {effectiveSource === 'ALLIANCE_DIRECT' && (
                <Link
                  href="/upgrade"
                  className="btn btn--secondary btn--sm"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    textDecoration: 'none',
                  }}
                >
                  <Sparkles size={14} />
                  <span>Upgrade to Upward PM</span>
                  <ArrowUpRight size={13} />
                </Link>
              )}
            </div>
          </div>

          <form onSubmit={handleProfileSubmit(onSaveProfile)} className="alliance-settings__form">
            <div>
              <label htmlFor="pmTitle" className="alliance-settings__field-label">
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
                <p className="alliance-settings__field-error">{profileErrors.pmTitle.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="bio" className="alliance-settings__field-label">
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
                <p className="alliance-settings__field-error">{profileErrors.bio.message}</p>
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
      )}

      {activeTab === 'payment' && (
        <section className="alliance-settings__section">
          {isUpwardPm ? (
            <>
              <div className="alliance-settings__section-top">
                <div>
                  <h2 className="alliance-settings__section-title">Settlement Accounts</h2>
                  <p className="alliance-settings__section-subtitle">
                    Managed on Upward PM.
                  </p>
                </div>

                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={isRedirectingToPm}
                  onClick={handleRedirectToUpwardPmSettings}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  {isRedirectingToPm ? (
                    <>
                      <Loader2 size={15} className="alliance-settings__spin" />
                      <span>Redirecting to Upward PM...</span>
                    </>
                  ) : (
                    <>
                      <span>Manage on Upward PM</span>
                      <ExternalLink size={14} />
                    </>
                  )}
                </button>
              </div>

              {upmSettlementAccounts.length > 0 ? (
                <DataTable
                  columns={settlementColumns}
                  data={upmSettlementAccounts}
                  keyExtractor={(acc) => acc.uuid}
                />
              ) : (
                <div className="alliance-settings__empty">
                  No settlement bank accounts configured yet. Add one on Upward PM to receive rent and commission payouts.
                </div>
              )}
            </>
          ) : (
            <>
              <div className="alliance-settings__section-top">
                <div>
                  <h2 className="alliance-settings__section-title">Commission Payout Account</h2>
                  <p className="alliance-settings__section-subtitle">
                    Bank account where your referral commissions will be deposited.
                  </p>
                </div>
                {profile?.payoutAccount && (
                  <span className="alliance-settings__pill alliance-settings__pill--forest">
                    <CheckCircle2 size={12} />
                    Configured
                  </span>
                )}
              </div>

              <form onSubmit={handlePayoutSubmit(onSavePayout)} className="alliance-settings__form">
                <div className="alliance-settings__form-row">
                  <div>
                    <label className="alliance-settings__field-label">Select Bank</label>
                    <FormSelect
                      value={selectedBankCode || ''}
                      options={bankOptions}
                      onChange={handleBankSelect}
                      searchable
                      searchPlaceholder="Search Nigerian banks..."
                      placeholder={isLoadingBanks ? 'Loading banks...' : 'Choose your bank'}
                      disabled={isLoadingBanks}
                      icon={<Landmark size={15} />}
                    />
                    {payoutErrors.bankCode && (
                      <p className="alliance-settings__field-error">
                        {payoutErrors.bankCode.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="accountNumber" className="alliance-settings__field-label">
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
                      <p className="alliance-settings__field-error">
                        {payoutErrors.accountNumber.message}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="accountName" className="alliance-settings__field-label">
                    Verified Account Name
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="accountName"
                      type="text"
                      readOnly
                      placeholder={
                        isVerifyingBank
                          ? 'Verifying account with bank...'
                          : 'Auto-filled once bank & 10-digit account number are verified'
                      }
                      className="form-input"
                      style={{
                        background: 'var(--bg)',
                        cursor: 'default',
                        paddingRight: isVerifyingBank || isAccountVerified ? 38 : 13,
                      }}
                      {...registerPayout('accountName')}
                    />
                    {isVerifyingBank && (
                      <Loader2
                        size={16}
                        className="alliance-settings__spin"
                        style={{
                          position: 'absolute',
                          right: 12,
                          top: '50%',
                          marginTop: -8,
                          color: 'var(--forest)',
                        }}
                      />
                    )}
                    {!isVerifyingBank && isAccountVerified && watchedAccountName && (
                      <CheckCircle2
                        size={16}
                        style={{
                          position: 'absolute',
                          right: 12,
                          top: '50%',
                          marginTop: -8,
                          color: 'var(--forest)',
                        }}
                      />
                    )}
                  </div>
                  {bankVerifyError && (
                    <p className="alliance-settings__field-error">{bankVerifyError}</p>
                  )}
                  {!bankVerifyError && payoutErrors.accountName && (
                    <p className="alliance-settings__field-error">
                      {payoutErrors.accountName.message}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={
                      !isPayoutDirty ||
                      !isAccountVerified ||
                      isVerifyingBank ||
                      updateMutation.isPending
                    }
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
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default function AllianceSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="alliance-settings">
          <div
            className="animate-pulse"
            style={{ height: 320, borderRadius: 16, background: 'var(--border)' }}
          />
        </div>
      }
    >
      <AllianceSettingsContent />
    </Suspense>
  );
}
