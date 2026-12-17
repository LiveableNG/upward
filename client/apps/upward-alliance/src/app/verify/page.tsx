'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Building2, Award, CheckCircle2, Clock, Search, Upload, FileText, Loader2 } from 'lucide-react';
import { useToast } from '@upward/ui';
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
  const { profile, refreshAuth } = useAllianceAuth();

  const [method, setMethod] = useState<'NIESV' | 'COMPANY_DIRECTORY'>('NIESV');
  const [niesvNumber, setNiesvNumber] = useState(profile?.niesvNumber || '');
  const [verificationDocUrl, setVerificationDocUrl] = useState('');
  const [uploadedDocName, setUploadedDocName] = useState<string | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [companies, setCompanies] = useState<AllianceCompany[]>([]);
  const [selectedCompanyUuid, setSelectedCompanyUuid] = useState<string>('');
  const [addingNewCompany, setAddingNewCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyRcNumber, setNewCompanyRcNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const qs = companySearch.trim() ? `?search=${encodeURIComponent(companySearch.trim())}` : '';
        const res = await request<{ data: AllianceCompany[] }>(`/alliance/companies${qs}`);
        if (active) setCompanies(res.data || []);
      } catch {
        // ignore search errors
      }
    })();
    return () => {
      active = false;
    };
  }, [companySearch]);

  const handleCertificateFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setIsUploadingDoc(true);
    try {
      const presign = await request<{
        data: { uploadUrl: string; publicUrl: string };
      }>('/alliance/verification/document/presign', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || 'application/pdf',
          fileSize: file.size,
        }),
      });

      const putRes = await fetch(presign.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/pdf' },
        body: file,
      });
      if (!putRes.ok) throw new Error('Certificate upload failed');

      setVerificationDocUrl(presign.data.publicUrl);
      setUploadedDocName(file.name);
      toast.success('NIESV certificate uploaded');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload certificate');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      toast.success('Verification details submitted for approval!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit verification');
    } finally {
      setIsSubmitting(false);
    }
  };

  const status = profile?.verificationStatus || 'UNVERIFIED';

  return (
    <div className="alliance-page" style={{ maxWidth: 760 }}>
      <div className="page-header" style={{ marginBottom: 24 }}>
        <h1 className="page-title">Agent & PM Verification</h1>
        <p className="page-subtitle">
          Viewing shared links works right away. Complete verification via NIESV certification or an
          approved real estate firm to publish listings and co-broke across the closed network.
        </p>
      </div>

      <div
        className="alliance-card"
        style={{
          padding: 20,
          marginBottom: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          borderLeft: `4px solid ${status === 'VERIFIED' ? '#16a34a' : status === 'PENDING_VERIFICATION' ? '#d97706' : 'var(--forest)'}`,
        }}
      >
        {status === 'VERIFIED' ? (
          <CheckCircle2 size={24} color="#16a34a" />
        ) : status === 'PENDING_VERIFICATION' ? (
          <Clock size={24} color="#d97706" />
        ) : (
          <ShieldCheck size={24} color="var(--forest)" />
        )}
        <div>
          <strong style={{ display: 'block', fontSize: 15 }}>
            Current Status: {status.replace('_', ' ')}
          </strong>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {status === 'VERIFIED'
              ? 'You have full access to publish listings, co-broke, and manage referrals.'
              : status === 'PENDING_VERIFICATION'
                ? 'Your submission is under review by your company admin or the Upward verification team.'
                : 'Verify your credentials below to unlock full marketplace publishing and brokerage tools.'}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
        <button
          type="button"
          onClick={() => setMethod('NIESV')}
          className="alliance-card"
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            border: method === 'NIESV' ? '2px solid var(--forest)' : '1px solid var(--border)',
          }}
        >
          <Award size={20} color="var(--forest)" style={{ marginBottom: 8 }} />
          <strong style={{ display: 'block', marginBottom: 4 }}>NIESV Certification</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Verify with your NIESV membership number and certification document.
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMethod('COMPANY_DIRECTORY')}
          className="alliance-card"
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            border: method === 'COMPANY_DIRECTORY' ? '2px solid var(--forest)' : '1px solid var(--border)',
          }}
        >
          <Building2 size={20} color="var(--forest)" style={{ marginBottom: 8 }} />
          <strong style={{ display: 'block', marginBottom: 4 }}>Approved Company</strong>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Select a recognized real estate firm or submit your company for review.
          </span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="alliance-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {method === 'NIESV' ? (
          <>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                NIESV Membership / Certification Number *
              </label>
              <input
                type="text"
                required
                value={niesvNumber}
                onChange={(e) => setNiesvNumber(e.target.value)}
                placeholder="e.g., ANIVS-12345"
                className="form-input"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Upload NIESV Certificate (PDF, JPG, PNG — max 10MB)
              </label>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  padding: 16,
                  borderRadius: 10,
                  border: '2px dashed var(--border)',
                  background: 'var(--bg)',
                  cursor: 'pointer',
                  fontSize: 13,
                }}
              >
                {isUploadingDoc ? (
                  <>
                    <Loader2 size={18} />
                    <span>Uploading certificate...</span>
                  </>
                ) : uploadedDocName ? (
                  <>
                    <FileText size={18} color="#16a34a" />
                    <span style={{ color: '#065f46', fontWeight: 600 }}>
                      Uploaded: {uploadedDocName} (click to replace)
                    </span>
                  </>
                ) : (
                  <>
                    <Upload size={18} color="var(--forest)" />
                    <span>Click to upload NIESV certificate PDF or photo</span>
                  </>
                )}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleCertificateFile(e.target.files)}
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: 13, fontWeight: 600 }}>
                {addingNewCompany ? 'Add Your Real Estate Company' : 'Select Your Company'}
              </label>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ fontSize: 12, padding: '6px 10px' }}
                onClick={() => setAddingNewCompany((prev) => !prev)}
              >
                {addingNewCompany ? 'Choose from directory' : "My company isn't listed"}
              </button>
            </div>

            {!addingNewCompany ? (
              <>
                <div style={{ position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    placeholder="Search recognized companies..."
                    className="form-input"
                    style={{ paddingLeft: 36 }}
                  />
                </div>
                <select
                  value={selectedCompanyUuid}
                  onChange={(e) => setSelectedCompanyUuid(e.target.value)}
                  required
                  className="form-input"
                >
                  <option value="">-- Select a company --</option>
                  {companies.map((c) => (
                    <option key={c.uuid} value={c.uuid}>
                      {c.name} {c.isPreVetted ? '(Pre-vetted)' : ''}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="e.g., Prime Homes & Estates Ltd"
                    className="form-input"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    CAC / RC Number (optional)
                  </label>
                  <input
                    type="text"
                    value={newCompanyRcNumber}
                    onChange={(e) => setNewCompanyRcNumber(e.target.value)}
                    placeholder="e.g., RC 1234567"
                    className="form-input"
                  />
                </div>
              </>
            )}
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button type="submit" className="btn btn--primary" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting...' : 'Submit Verification'}
          </button>
        </div>
      </form>
    </div>
  );
}
