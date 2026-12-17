'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Info,
  X,
  Layers,
} from 'lucide-react';
import { useToast } from '@upward/ui';
import { calculateFlexibleRentPlans } from '@upward/client-shared';
import { request } from '@/lib/api-client';

interface UploadedMediaItem {
  localId: string;
  previewUrl: string;
  status: 'uploading' | 'uploaded' | 'error';
  storageKey?: string;
  publicUrl?: string;
  mimeType: string;
  fileSize: number;
  error?: string;
}

interface BulkUnitDraft {
  id: string;
  title: string;
  description: string;
  price: string;
  propertyType: string;
  bedrooms: string;
  bathrooms: string;
  city: string;
  state: string;
  address: string;
  visibility: 'ALLIANCE' | 'PRIVATE';
  allowFlexibleRent: boolean;
  allowQuarterly: boolean;
  allowBiannual: boolean;
  coBrokerCommissionRate: string;
  subAgentCommissionRate: string;
  media: UploadedMediaItem[];
}

const FLEXIBLE_RENT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true';

function createEmptyUnit(index: number): BulkUnitDraft {
  return {
    id: `unit-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    title: '',
    description: '',
    price: '',
    propertyType: 'Apartment',
    bedrooms: '2',
    bathrooms: '2',
    city: '',
    state: 'Lagos',
    address: '',
    visibility: 'ALLIANCE',
    allowFlexibleRent: FLEXIBLE_RENT_ENABLED,
    allowQuarterly: FLEXIBLE_RENT_ENABLED,
    allowBiannual: FLEXIBLE_RENT_ENABLED,
    coBrokerCommissionRate: '5',
    subAgentCommissionRate: '',
    media: [],
  };
}

export default function BulkUploadListingsPage() {
  const router = useRouter();
  const toast = useToast();

  const [units, setUnits] = useState<BulkUnitDraft[]>([createEmptyUnit(1), createEmptyUnit(2)]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const updateUnit = (id: string, patch: Partial<BulkUnitDraft>) => {
    setUnits((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  };

  const addUnit = () => {
    if (units.length >= 10) {
      toast.error('You can upload up to 10 units at once');
      return;
    }
    setUnits((prev) => [...prev, createEmptyUnit(prev.length + 1)]);
  };

  const removeUnit = (id: string) => {
    if (units.length <= 1) return;
    setUnits((prev) => prev.filter((u) => u.id !== id));
  };

  // Eager parallel background upload as soon as images are selected!
  const handleSelectFiles = async (unitId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;

    const selected = Array.from(files).slice(0, 10);
    const pendingItems: UploadedMediaItem[] = selected.map((file, idx) => ({
      localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
      mimeType: file.type || 'image/jpeg',
      fileSize: file.size,
    }));

    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, media: [...u.media, ...pendingItems].slice(0, 10) } : u,
      ),
    );

    await Promise.all(
      selected.map(async (file, idx) => {
        const item = pendingItems[idx]!;
        try {
          const presign = await request<{
            data: {
              storageKey: string;
              uploadUrl: string;
              publicUrl: string;
              mimeType: string;
              fileSize: number;
            };
          }>('/pm/alliance/listings/media/presign-temp', {
            method: 'POST',
            body: JSON.stringify({
              filename: file.name,
              mimeType: file.type || 'image/jpeg',
              fileSize: file.size,
            }),
          });

          const putRes = await fetch(presign.data.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type || 'image/jpeg' },
            body: file,
          });

          if (!putRes.ok) {
            throw new Error('S3 upload failed');
          }

          setUnits((prev) =>
            prev.map((u) =>
              u.id === unitId
                ? {
                    ...u,
                    media: u.media.map((m) =>
                      m.localId === item.localId
                        ? {
                            ...m,
                            status: 'uploaded',
                            storageKey: presign.data.storageKey,
                            publicUrl: presign.data.publicUrl,
                          }
                        : m,
                    ),
                  }
                : u,
            ),
          );
        } catch (err: any) {
          setUnits((prev) =>
            prev.map((u) =>
              u.id === unitId
                ? {
                    ...u,
                    media: u.media.map((m) =>
                      m.localId === item.localId
                        ? { ...m, status: 'error', error: err?.message || 'Upload failed' }
                        : m,
                    ),
                  }
                : u,
            ),
          );
        }
      }),
    );
  };

  const removeMedia = (unitId: string, localId: string) => {
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, media: u.media.filter((m) => m.localId !== localId) } : u,
      ),
    );
  };

  const anyUploading = units.some((u) => u.media.some((m) => m.status === 'uploading'));

  const handleSubmit = async (publishImmediately: boolean) => {
    const validUnits = units.filter((u) => u.title.trim().length > 0);
    if (validUnits.length === 0) {
      toast.error('Please fill in at least one unit title');
      return;
    }
    if (anyUploading) {
      toast.error('Please wait for images to finish uploading');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        units: validUnits.map((u) => {
          const plans: ('ANNUAL' | 'BIANNUAL' | 'QUARTERLY')[] = ['ANNUAL'];
          if (u.allowFlexibleRent && u.allowBiannual) plans.push('BIANNUAL');
          if (u.allowFlexibleRent && u.allowQuarterly) plans.push('QUARTERLY');

          return {
            title: u.title.trim(),
            description: u.description.trim() || undefined,
            targetType: 'UNIT' as const,
            intent: 'RENT' as const,
            visibility: u.visibility,
            currency: 'NGN',
            price: Number(u.price) || 0,
            address: u.address.trim() || undefined,
            city: u.city.trim() || undefined,
            state: u.state.trim() || undefined,
            propertyType: u.propertyType.trim() || undefined,
            bedrooms: u.bedrooms ? Number(u.bedrooms) : undefined,
            bathrooms: u.bathrooms ? Number(u.bathrooms) : undefined,
            allowFlexibleRent: u.allowFlexibleRent,
            allowedPaymentPlans: plans,
            coBrokerCommissionType: u.coBrokerCommissionRate ? ('PERCENTAGE' as const) : undefined,
            coBrokerCommissionRate: u.coBrokerCommissionRate
              ? Number(u.coBrokerCommissionRate)
              : undefined,
            subAgentCommissionRate: u.subAgentCommissionRate
              ? Number(u.subAgentCommissionRate)
              : undefined,
            publishImmediately,
            media: u.media
              .filter((m) => m.status === 'uploaded' && m.storageKey && m.publicUrl)
              .map((m) => ({
                storageKey: m.storageKey!,
                publicUrl: m.publicUrl!,
                mimeType: m.mimeType,
                fileSize: m.fileSize,
              })),
          };
        }),
      };

      const res = await request<{ data: { count: number } }>('/pm/alliance/listings/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      toast.success(
        `${res.data.count} unit${res.data.count > 1 ? 's' : ''} ${publishImmediately ? 'published' : 'saved as drafts'}!`,
      );
      router.push('/listings');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save bulk units');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="alliance-page">
      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}
      >
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Layers size={22} />
            <span>Bulk Multi-Unit Upload (Up to 10 Units)</span>
          </h1>
          <p className="page-subtitle">
            Add unit details on the left and select multiple images on the right — photos upload
            automatically in the background as soon as you pick them.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={addUnit}
            disabled={units.length >= 10}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={16} />
            <span>Add Unit ({units.length}/10)</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            disabled={isSubmitting || anyUploading}
            onClick={() => handleSubmit(false)}
          >
            Save All Drafts
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={isSubmitting || anyUploading}
            onClick={() => handleSubmit(true)}
          >
            {isSubmitting ? 'Publishing...' : 'Publish All Units'}
          </button>
        </div>
      </div>

      {/* PM Upfront Payout Assurance Banner (On hold pending Imperial Banking terms) */}
      {FLEXIBLE_RENT_ENABLED && (
        <div
          className="alliance-card"
          style={{
            padding: '14px 18px',
            marginBottom: 20,
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            color: '#065f46',
            fontSize: 13,
          }}
        >
          <Info size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>Flexible Rent Assurance:</strong> When you enable Quarterly or Biannual rent plans,
            interested tenants see flexible installment options —{' '}
            <strong>you still receive 100% of the annual rent upfront</strong> through Imperial Banking.
          </span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {units.map((unit, idx) => {
          const plans: string[] = ['ANNUAL'];
          if (unit.allowFlexibleRent && unit.allowBiannual) plans.push('BIANNUAL');
          if (unit.allowFlexibleRent && unit.allowQuarterly) plans.push('QUARTERLY');
          const breakdown = calculateFlexibleRentPlans(
            Number(unit.price) || 0,
            'NGN',
            plans,
            unit.allowFlexibleRent,
          );

          return (
            <div key={unit.id} className="alliance-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16,
                  paddingBottom: 12,
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <strong style={{ fontSize: 15 }}>Unit #{idx + 1}</strong>
                {units.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeUnit(unit.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: 'transparent',
                      border: 'none',
                      color: '#dc2626',
                      cursor: 'pointer',
                      fontSize: 13,
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              {/* Split Pane: Left = Unit Details, Right = Eager Multi-Image Upload */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: 24 }}>
                {/* LEFT PANE */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Unit Title *
                      </label>
                      <input
                        type="text"
                        value={unit.title}
                        onChange={(e) => updateUnit(unit.id, { title: e.target.value })}
                        placeholder="e.g., 2 Bedroom Serviced Flat — Lekki Phase 1"
                        className="form-input"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Annual Rent (NGN) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={unit.price}
                        onChange={(e) => updateUnit(unit.id, { price: e.target.value })}
                        placeholder="4000000"
                        className="form-input"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Property Type
                      </label>
                      <input
                        type="text"
                        value={unit.propertyType}
                        onChange={(e) => updateUnit(unit.id, { propertyType: e.target.value })}
                        className="form-input"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Beds
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={unit.bedrooms}
                        onChange={(e) => updateUnit(unit.id, { bedrooms: e.target.value })}
                        className="form-input"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Baths
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={unit.bathrooms}
                        onChange={(e) => updateUnit(unit.id, { bathrooms: e.target.value })}
                        className="form-input"
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Visibility
                      </label>
                      <select
                        value={unit.visibility}
                        onChange={(e) =>
                          updateUnit(unit.id, { visibility: e.target.value as 'ALLIANCE' | 'PRIVATE' })
                        }
                        className="form-input"
                      >
                        <option value="ALLIANCE">All Agents & Tenants</option>
                        <option value="PRIVATE">Tenants Only (Hide from Agents)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: 10 }}>
                    <input
                      type="text"
                      value={unit.city}
                      onChange={(e) => updateUnit(unit.id, { city: e.target.value })}
                      placeholder="City / Area (e.g. Lekki)"
                      className="form-input"
                    />
                    <input
                      type="text"
                      value={unit.state}
                      onChange={(e) => updateUnit(unit.id, { state: e.target.value })}
                      placeholder="State"
                      className="form-input"
                    />
                    <input
                      type="text"
                      value={unit.address}
                      onChange={(e) => updateUnit(unit.id, { address: e.target.value })}
                      placeholder="Street / Estate address"
                      className="form-input"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={unit.description}
                    onChange={(e) => updateUnit(unit.id, { description: e.target.value })}
                    placeholder="Unit highlights, service charge, amenities..."
                    className="form-input"
                  />

                  {/* Flexible Rent & Commission Controls */}
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {FLEXIBLE_RENT_ENABLED && (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={unit.allowFlexibleRent}
                              onChange={(e) => updateUnit(unit.id, { allowFlexibleRent: e.target.checked })}
                            />
                            <span>Enable Flexible Rent Plans (Quarterly / Biannual)</span>
                          </label>

                          {unit.allowFlexibleRent && (
                            <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <input
                                  type="checkbox"
                                  checked={unit.allowQuarterly}
                                  onChange={(e) => updateUnit(unit.id, { allowQuarterly: e.target.checked })}
                                />
                                Quarterly
                              </label>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <input
                                  type="checkbox"
                                  checked={unit.allowBiannual}
                                  onChange={(e) => updateUnit(unit.id, { allowBiannual: e.target.checked })}
                                />
                                Biannual
                              </label>
                            </div>
                          )}
                        </div>

                        {unit.allowFlexibleRent && Number(unit.price) > 0 && (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                            {breakdown.options
                              .filter((o) => o.plan !== 'ANNUAL')
                              .map((opt) => (
                                <span
                                  key={opt.plan}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    background: '#fff7ed',
                                    color: '#9a3412',
                                    fontWeight: 600,
                                  }}
                                >
                                  {opt.label}: {opt.formattedInstallment}
                                  {opt.periodSuffix}
                                </span>
                              ))}
                          </div>
                        )}
                      </>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                          Co-Broker Commission Split (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={unit.coBrokerCommissionRate}
                          onChange={(e) => updateUnit(unit.id, { coBrokerCommissionRate: e.target.value })}
                          placeholder="e.g. 5"
                          className="form-input"
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                          Sub-Agent Commission Split (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={unit.subAgentCommissionRate}
                          onChange={(e) => updateUnit(unit.id, { subAgentCommissionRate: e.target.value })}
                          placeholder="Optional"
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT PANE: Eager Multi-Image Upload */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: 20,
                      borderRadius: 12,
                      border: '2px dashed var(--border)',
                      background: 'var(--bg)',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <Upload size={22} color="var(--forest)" />
                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                      Select multiple photos (uploads immediately)
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      JPG, PNG, WEBP • Up to 10 images per unit
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => handleSelectFiles(unit.id, e.target.files)}
                    />
                  </label>

                  {unit.media.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                      {unit.media.map((m) => (
                        <div
                          key={m.localId}
                          style={{
                            position: 'relative',
                            borderRadius: 8,
                            overflow: 'hidden',
                            aspectRatio: '4 / 3',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <img
                            src={m.previewUrl}
                            alt="Unit preview"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          <button
                            type="button"
                            onClick={() => removeMedia(unit.id, m.localId)}
                            aria-label="Remove image"
                            style={{
                              position: 'absolute',
                              top: 4,
                              right: 4,
                              width: 22,
                              height: 22,
                              borderRadius: '50%',
                              border: 'none',
                              background: 'rgba(15, 23, 42, 0.75)',
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={12} />
                          </button>
                          <div
                            style={{
                              position: 'absolute',
                              left: 4,
                              bottom: 4,
                              padding: '2px 6px',
                              borderRadius: 999,
                              fontSize: 10,
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              background:
                                m.status === 'uploaded'
                                  ? 'rgba(22, 163, 74, 0.9)'
                                  : m.status === 'error'
                                    ? 'rgba(220, 38, 38, 0.9)'
                                    : 'rgba(15, 23, 42, 0.85)',
                              color: '#fff',
                            }}
                          >
                            {m.status === 'uploading' && <Loader2 size={10} />}
                            {m.status === 'uploaded' && <CheckCircle2 size={10} />}
                            {m.status === 'error' && <AlertCircle size={10} />}
                            <span>
                              {m.status === 'uploading'
                                ? 'Uploading'
                                : m.status === 'uploaded'
                                  ? 'Ready'
                                  : 'Error'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
