'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Building2,
  CheckCircle2,
  Clock,
  Upload,
  FileText,
  Loader2,
  ArrowRight,
  AlertCircle,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { FormSelect, type SelectOption, useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

interface AllianceCompany {
  uuid: string;
  name: string;
  rcNumber?: string | null;
  isPreVetted: boolean;
  status: string;
}

export default function AllianceVerificationPage() {
  const toast = useToast();
  const { profile, identitySource, refreshAuth } = useAllianceAuth();

  const [method, setMethod] = useState<'NIESV' | 'COMPANY_DIRECTORY'>('NIESV');
  const [niesvNumber, setNiesvNumber] = useState(profile?.niesvNumber || '');
  const [verificationDocUrl, setVerificationDocUrl] = useState(profile?.verificationDocUrl || '');
  const [signedDocUrl, setSignedDocUrl] = useState<string | null>(
    profile?.signedVerificationDocUrl || profile?.verificationDocUrl || null,
  );
  const [uploadedDocName, setUploadedDocName] = useState<string | null>(
    profile?.verificationDocUrl ? 'Uploaded NIESV Certificate' : null,
  );
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isRemovingDoc, setIsRemovingDoc] = useState(false);

  useEffect(() => {
    if (!profile) return;
    if (profile.niesvNumber && !niesvNumber) {
      setNiesvNumber(profile.niesvNumber);
    }
    if (profile.verificationDocUrl && !verificationDocUrl) {
      setVerificationDocUrl(profile.verificationDocUrl);
      setSignedDocUrl(profile.signedVerificationDocUrl || profile.verificationDocUrl);
      const rawName = profile.verificationDocUrl.split('/').pop() || 'Uploaded NIESV Certificate';
      setUploadedDocName(rawName);
    }
  }, [profile]);
  const [companies, setCompanies] = useState<AllianceCompany[]>([]);
  const [selectedCompanyUuid, setSelectedCompanyUuid] = useState<string>('');
  const [addingNewCompany, setAddingNewCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyRcNumber, setNewCompanyRcNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const status = profile?.verificationStatus || 'UNVERIFIED';
  const isSubAgent = Boolean(profile?.parentProfileId);
  const isVerifiedPartner =
    (identitySource === 'UPWARD_PM' || identitySource === 'GOOD_TENANTS') &&
    Boolean(profile?.isEnabled);
  const isAlreadyVerified = status === 'VERIFIED' || isVerifiedPartner;

  useEffect(() => {
    if (isAlreadyVerified || isSubAgent) return;
    let active = true;
    (async () => {
      try {
        const res = await request<{ data: AllianceCompany[] }>('/alliance/companies');
        if (active) setCompanies(res.data || []);
      } catch {
        // ignore company fetch errors
      }
    })();
    return () => {
      active = false;
    };
  }, [isAlreadyVerified, isSubAgent]);

  const companyOptions = useMemo<SelectOption[]>(
    () =>
      companies.map((c) => ({
        value: c.uuid,
        label: c.isPreVetted ? `${c.name} (Pre-vetted)` : c.name,
      })),
    [companies],
  );

  const handleCertificateFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setIsUploadingDoc(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read certificate file'));
        reader.readAsDataURL(file);
      });

      const uploaded = await request<{
        data: { publicUrl: string; signedUrl?: string; storageKey: string };
      }>('/alliance/verification/document/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || 'application/pdf',
          base64Data,
        }),
      });

      // If user already had a temporary unsaved file uploaded in this session, clean it up from S3
      if (verificationDocUrl && verificationDocUrl !== profile?.verificationDocUrl) {
        await request('/alliance/verification/document', {
          method: 'DELETE',
          body: JSON.stringify({ url: verificationDocUrl }),
        }).catch(() => undefined);
      }

      setVerificationDocUrl(uploaded.data.publicUrl);
      setSignedDocUrl(uploaded.data.signedUrl || uploaded.data.publicUrl);
      setUploadedDocName(file.name);
      toast.success('Certificate uploaded');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload certificate');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleRemoveCertificate = async () => {
    if (!verificationDocUrl || isRemovingDoc) return;
    setIsRemovingDoc(true);
    try {
      await request('/alliance/verification/document', {
        method: 'DELETE',
        body: JSON.stringify({ url: verificationDocUrl }),
      });
      setVerificationDocUrl('');
      setSignedDocUrl(null);
      setUploadedDocName(null);
      await refreshAuth();
      toast.success('Certificate removed');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to remove certificate');
    } finally {
      setIsRemovingDoc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (method === 'COMPANY_DIRECTORY' && !addingNewCompany && !selectedCompanyUuid) {
      toast.error('Please select your company');
      return;
    }

    setIsSubmitting(true);
    try {
      await request('/alliance/verification/submit', {
        method: 'POST',
        body: JSON.stringify(
          method === 'NIESV'
            ? {
                method: 'NIESV',
                niesvNumber: niesvNumber.trim(),
                verificationDocUrl: verificationDocUrl.trim() || undefined,
              }
            : {
                method: 'COMPANY_DIRECTORY',
                companyUuid: !addingNewCompany ? selectedCompanyUuid || undefined : undefined,
                newCompanyName: addingNewCompany ? newCompanyName.trim() : undefined,
                newCompanyRcNumber: addingNewCompany ? newCompanyRcNumber.trim() || undefined : undefined,
              },
        ),
      });
      await refreshAuth();
      toast.success('Verification details submitted for review');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit verification');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Admin-approved PMs, already-verified agents, and supervised sub-agents don't need the submission form
  if (isAlreadyVerified || isSubAgent) {
    const isPendingSubAgent = isSubAgent && profile?.subAgentStatus !== 'APPROVED';
    return (
      <div className="alliance-settings" style={{ maxWidth: 760 }}>
        <header className="alliance-settings__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="alliance-settings__title" style={{ margin: 0 }}>
              Verification
            </h1>
            {isPendingSubAgent ? (
              <span className="alliance-settings__pill alliance-settings__pill--amber">
                <Clock size={12} />
                Pending Principal Approval
              </span>
            ) : (
              <span className="alliance-settings__pill alliance-settings__pill--forest">
                <CheckCircle2 size={12} />
                Verified
              </span>
            )}
          </div>
          <p className="alliance-settings__subtitle" style={{ marginTop: 8 }}>
            {isPendingSubAgent
              ? 'Your verification is handled through your supervising Principal. Once they approve your request, your account is automatically verified.'
              : isSubAgent
                ? 'Your account is verified under your supervising Principal agency.'
                : 'Your account is verified with full access to publish listings and co-broke on Upward Alliance.'}
          </p>
        </header>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link
            href="/discover"
            className="btn btn--primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
          >
            <span>Explore Listings</span>
            <ArrowRight size={15} />
          </Link>
          <Link
            href="/settings"
            className="btn btn--secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
          >
            <span>View Profile</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="alliance-settings" style={{ maxWidth: 760 }}>
      <header className="alliance-settings__header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="alliance-settings__title" style={{ margin: 0 }}>
            Verification
          </h1>
          {status === 'PENDING_VERIFICATION' && (
            <span className="alliance-settings__pill alliance-settings__pill--amber">
              <Clock size={12} />
              Under Review
            </span>
          )}
          {status === 'REJECTED' && (
            <span className="alliance-settings__pill alliance-settings__pill--danger">
              <AlertCircle size={12} />
              Action Needed
            </span>
          )}
        </div>
        <p className="alliance-settings__subtitle" style={{ marginTop: 8 }}>
          {status === 'PENDING_VERIFICATION'
            ? 'Your submission is being reviewed. You can update your details below if needed.'
            : 'Submit your NIESV certification or verify through an approved real estate firm to publish listings.'}
        </p>
      </header>

      <nav className="alliance-settings__nav" aria-label="Verification method">
        <button
          type="button"
          className={`alliance-settings__nav-item${method === 'NIESV' ? ' alliance-settings__nav-item--active' : ''}`}
          onClick={() => setMethod('NIESV')}
        >
          NIESV Certification
        </button>
        <button
          type="button"
          className={`alliance-settings__nav-item${method === 'COMPANY_DIRECTORY' ? ' alliance-settings__nav-item--active' : ''}`}
          onClick={() => setMethod('COMPANY_DIRECTORY')}
        >
          Approved Company
        </button>
      </nav>

      <form onSubmit={handleSubmit} className="alliance-settings__section alliance-settings__form">
        {method === 'NIESV' ? (
          <>
            <div>
              <label htmlFor="niesvNumber" className="alliance-settings__field-label">
                NIESV Membership / Certification Number *
              </label>
              <input
                id="niesvNumber"
                type="text"
                required
                value={niesvNumber}
                onChange={(e) => setNiesvNumber(e.target.value)}
                placeholder="e.g., ANIVS-12345"
                className="form-input"
              />
            </div>

            <div>
              <label className="alliance-settings__field-label">
                NIESV Certificate (PDF, JPG, PNG — max 10MB)
              </label>

              {verificationDocUrl ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                    <FileText size={18} color="var(--forest)" style={{ flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          color: 'var(--text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {uploadedDocName || 'Uploaded NIESV Certificate'}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Attached to your verification submission
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {signedDocUrl && (
                      <a
                        href={signedDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--secondary btn--sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, textDecoration: 'none' }}
                      >
                        <span>View</span>
                        <ExternalLink size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={isRemovingDoc}
                      onClick={() => void handleRemoveCertificate()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        color: 'var(--danger, #dc2626)',
                      }}
                    >
                      {isRemovingDoc ? <Loader2 size={13} className="alliance-settings__spin" /> : <Trash2 size={13} />}
                      <span>{isRemovingDoc ? 'Removing...' : 'Remove'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    padding: '20px 16px',
                    borderRadius: 12,
                    border: '1.5px dashed var(--border-strong)',
                    background: 'var(--bg)',
                    cursor: 'pointer',
                    fontSize: 13.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {isUploadingDoc ? (
                    <>
                      <Loader2 size={17} className="alliance-settings__spin" />
                      <span>Uploading certificate...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={17} color="var(--forest)" />
                      <span>Click to upload certificate PDF or photo</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleCertificateFile(e.target.files)}
                  />
                </label>
              )}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <label className="alliance-settings__field-label" style={{ marginBottom: 0 }}>
                {addingNewCompany ? 'Add Your Real Estate Company' : 'Select Your Company'}
              </label>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setAddingNewCompany((prev) => !prev)}
              >
                {addingNewCompany ? 'Choose from directory' : "My company isn't listed"}
              </button>
            </div>

            {!addingNewCompany ? (
              <FormSelect
                value={selectedCompanyUuid}
                options={companyOptions}
                onChange={setSelectedCompanyUuid}
                searchable
                searchPlaceholder="Search companies..."
                placeholder="Choose a real estate firm"
                icon={<Building2 size={15} />}
              />
            ) : (
              <div className="alliance-settings__form-row">
                <div>
                  <label htmlFor="newCompanyName" className="alliance-settings__field-label">
                    Company Name *
                  </label>
                  <input
                    id="newCompanyName"
                    type="text"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="e.g., Prime Homes & Estates Ltd"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="newCompanyRcNumber" className="alliance-settings__field-label">
                    CAC / RC Number (optional)
                  </label>
                  <input
                    id="newCompanyRcNumber"
                    type="text"
                    value={newCompanyRcNumber}
                    onChange={(e) => setNewCompanyRcNumber(e.target.value)}
                    placeholder="e.g., RC 1234567"
                    className="form-input"
                  />
                </div>
              </div>
            )}
          </>
        )}

        {(() => {
          const isPendingReview = status === 'PENDING_VERIFICATION';
          const isNiesvDirty =
            !isPendingReview ||
            profile?.verificationMethod !== 'NIESV' ||
            niesvNumber.trim() !== (profile?.niesvNumber || '').trim() ||
            (verificationDocUrl || '') !== (profile?.verificationDocUrl || '');
          const isNiesvValid = niesvNumber.trim().length > 0;
          const isCompanyValid = addingNewCompany
            ? newCompanyName.trim().length > 0
            : selectedCompanyUuid.length > 0;
          const canSubmit =
            method === 'NIESV' ? isNiesvValid && isNiesvDirty : isCompanyValid;
          const buttonLabel = isSubmitting
            ? 'Submitting...'
            : isPendingReview
              ? canSubmit
                ? 'Update Submission'
                : 'Submitted · Under Review'
              : 'Submit Verification';

          return (
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={isSubmitting || isUploadingDoc || isRemovingDoc || !canSubmit}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  opacity: !canSubmit && !isSubmitting ? 0.55 : 1,
                }}
              >
                <ShieldCheck size={15} />
                <span>{buttonLabel}</span>
              </button>
            </div>
          );
        })()}
      </form>
    </div>
  );
}
