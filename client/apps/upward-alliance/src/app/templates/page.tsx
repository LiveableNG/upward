'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Trash2,
  Eye,
  Pencil,
  Save,
  Printer,
  ExternalLink,
  Copy,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { ConfirmationModal, useToast } from '@upward/ui';
import { request } from '@/lib/api-client';

interface PlaceholderDef {
  key: string;
  token: string;
  label: string;
  category: string;
  example: string;
}

interface TemplateRecord {
  id: number;
  uuid: string;
  name: string;
  type: string;
  content: string;
  isFile?: boolean;
  previewUrl?: string | null;
  updatedAt?: string;
}

interface DefaultTemplateDef {
  name: string;
  type: string;
  content: string;
}

interface TemplatesPayload {
  templates: TemplateRecord[];
  canManage: boolean;
  defaultTemplate: DefaultTemplateDef;
  placeholders: PlaceholderDef[];
}

const TEMPLATE_TYPES = [
  { value: 'LEASE_AGREEMENT', label: 'Tenancy / Lease Agreement' },
  { value: 'OFFER_LETTER', label: 'Offer Letter' },
  { value: 'TENANCY_ADDENDUM', label: 'Tenancy Addendum' },
];

const SAMPLE_PREVIEW_VALUES: Record<string, string> = {
  tenant_name: 'Chinedu Okafor',
  tenant_email: 'chinedu.okafor@example.com',
  tenant_phone: '+234 803 555 0142',
  property_name: 'Lekki Garden Court',
  unit_name: 'Flat 2B',
  property_address: '14 Admiralty Way, Lekki Phase 1, Lagos',
  rent_amount: '₦3,500,000',
  service_charge: '₦450,000',
  caution_fee: '₦350,000',
  legal_fee: '₦175,000',
  other_fees: '₦100,000',
  total_package: '₦4,575,000',
  lease_start_date: '1 February 2027',
  lease_end_date: '31 January 2028',
  tenancy_duration: '12 months',
  date: new Date().toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }),
  landlord_name: 'Prime Estates Limited',
  pm_company_name: 'Prime Estates Limited',
  pm_email: 'leasing@primeestates.ng',
  pm_phone: '+234 809 555 0199',
};

const LEGACY_ALIASES: Record<string, string> = {
  'tenant name': 'tenant_name',
  tenantname: 'tenant_name',
  'property name': 'property_name',
  propertyname: 'property_name',
  'unit name': 'unit_name',
  unitname: 'unit_name',
  'property address': 'property_address',
  'rent amount': 'rent_amount',
  'service charge': 'service_charge',
  'caution fee': 'caution_fee',
  'legal fee': 'legal_fee',
  'total amount': 'total_package',
  'total package': 'total_package',
  'lease start date': 'lease_start_date',
  'lease end date': 'lease_end_date',
  leaseduration: 'tenancy_duration',
  date: 'date',
  companyname: 'pm_company_name',
  'manager name': 'pm_company_name',
  companyphone: 'pm_phone',
  'company email': 'pm_email',
};

function renderPreviewContent(raw: string): string {
  if (!raw) return '';
  let out = raw.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const normalized = key.toLowerCase();
    return SAMPLE_PREVIEW_VALUES[normalized] ?? match;
  });
  out = out.replace(/\[([a-zA-Z][a-zA-Z0-9 ]{1,30})\]/g, (match, label: string) => {
    const normalized = label.trim().replace(/\s+/g, ' ').toLowerCase();
    const mapped = LEGACY_ALIASES[normalized];
    if (!mapped) return match;
    return SAMPLE_PREVIEW_VALUES[mapped] ?? match;
  });
  return out;
}

export default function ContractTemplatesStudioPage() {
  const toast = useToast();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [defaultTemplate, setDefaultTemplate] = useState<DefaultTemplateDef | null>(null);
  const [placeholders, setPlaceholders] = useState<PlaceholderDef[]>([]);

  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('LEASE_AGREEMENT');
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [deleteTarget, setDeleteTarget] = useState<TemplateRecord | null>(null);

  const loadTemplates = async (preferUuid?: string | null) => {
    setLoading(true);
    try {
      const res = await request<{ data: TemplatesPayload }>('/pm/alliance/templates');
      const data = res.data;
      setTemplates(data.templates || []);
      setCanManage(Boolean(data.canManage));
      setDefaultTemplate(data.defaultTemplate || null);
      setPlaceholders(data.placeholders || []);

      if (preferUuid) {
        const found = (data.templates || []).find((t) => t.uuid === preferUuid);
        if (found) {
          setSelectedUuid(found.uuid);
          setName(found.name);
          setType(found.type || 'LEASE_AGREEMENT');
          setContent(found.content || '');
          return;
        }
      }

      if (!selectedUuid && data.templates?.length > 0) {
        const first = data.templates[0]!;
        setSelectedUuid(first.uuid);
        setName(first.name);
        setType(first.type || 'LEASE_AGREEMENT');
        setContent(first.content || '');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load contract templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTemplates();
  }, []);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.uuid === selectedUuid) || null,
    [templates, selectedUuid],
  );

  const groupedPlaceholders = useMemo(() => {
    const map = new Map<string, PlaceholderDef[]>();
    for (const ph of placeholders) {
      const list = map.get(ph.category) || [];
      list.push(ph);
      map.set(ph.category, list);
    }
    return Array.from(map.entries());
  }, [placeholders]);

  const previewText = useMemo(() => renderPreviewContent(content), [content]);

  const handleSelectTemplate = (tpl: TemplateRecord) => {
    setSelectedUuid(tpl.uuid);
    setName(tpl.name);
    setType(tpl.type || 'LEASE_AGREEMENT');
    setContent(tpl.content || '');
    setMode(tpl.isFile ? 'preview' : 'edit');
  };

  const handleNewBlank = () => {
    setSelectedUuid(null);
    setName('');
    setType('LEASE_AGREEMENT');
    setContent('');
    setMode('edit');
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleLoadDefault = () => {
    if (!defaultTemplate) return;
    setSelectedUuid(null);
    setName(defaultTemplate.name);
    setType(defaultTemplate.type || 'LEASE_AGREEMENT');
    setContent(defaultTemplate.content);
    setMode('edit');
    toast.success('Loaded default Nigerian Residential Tenancy Agreement');
  };

  const handleInsertPlaceholder = (token: string) => {
    if (selectedTemplate?.isFile || !canManage) return;
    const el = textareaRef.current;
    if (!el || mode !== 'edit') {
      setContent((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
      setMode('edit');
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + token + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSave = async () => {
    if (!name.trim() || !content.trim()) {
      toast.error('Please enter both a template name and contract text');
      return;
    }
    setSaving(true);
    try {
      if (selectedUuid) {
        const res = await request<{ data: TemplateRecord }>(
          `/pm/alliance/templates/${selectedUuid}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: name.trim(),
              type,
              content,
            }),
          },
        );
        toast.success('Contract template updated');
        await loadTemplates(res.data.uuid);
      } else {
        const res = await request<{ data: TemplateRecord }>('/pm/alliance/templates', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            type,
            content,
          }),
        });
        toast.success('Contract template saved');
        await loadTemplates(res.data.uuid);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save contract template');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await request(`/pm/alliance/templates/${deleteTarget.uuid}`, { method: 'DELETE' });
      toast.success('Template deleted');
      const wasSelected = deleteTarget.uuid === selectedUuid;
      setDeleteTarget(null);
      if (wasSelected) {
        setSelectedUuid(null);
        setName('');
        setContent('');
      }
      await loadTemplates(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete template');
    } finally {
      setDeleting(false);
    }
  };

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=840,height=920');
    if (!win) {
      toast.error('Pop-up blocked. Please allow pop-ups to print or save as PDF.');
      return;
    }
    const escaped = previewText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    win.document.write(`<!doctype html>
<html><head><title>${name || 'Contract Template'}</title>
<style>
  body { font-family: Georgia, serif; line-height: 1.7; padding: 48px; color: #18181b; max-width: 780px; margin: 0 auto; }
  h1 { font-size: 18px; margin-bottom: 18px; border-bottom: 1px solid #d4d4d8; padding-bottom: 10px; }
  pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 13.5px; margin: 0; }
</style></head><body><h1>${(name || 'Contract Template').replace(/</g, '&lt;')}</h1><pre>${escaped}</pre></body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  if (loading) {
    return (
      <div className="alliance-page" style={{ display: 'flex', justifyContent: 'center', padding: 64 }}>
        <Loader2 size={24} className="alliance-settings__spin" color="var(--forest)" />
      </div>
    );
  }

  return (
    <div className="alliance-page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <FileText size={22} color="var(--forest)" />
            <span>Contract Studio</span>
          </h1>
          <p className="page-subtitle">
            Build reusable tenancy agreements with dynamic placeholders. Values auto-fill when an offer is sent to a tenant.
          </p>
        </div>
        {canManage && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn--secondary" onClick={handleNewBlank} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={14} />
              <span>New Blank Template</span>
            </button>
            <button type="button" className="btn btn--primary" onClick={handleLoadDefault} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Copy size={14} />
              <span>Load Upward Default Nigerian Tenancy Agreement</span>
            </button>
          </div>
        )}
      </div>

      {!canManage && (
        <div
          className="alliance-card"
          style={{
            padding: '12px 16px',
            marginBottom: 16,
            background: '#fff7ed',
            border: '1px solid #fed7aa',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
            color: '#9a3412',
          }}
        >
          <ShieldAlert size={16} style={{ flexShrink: 0 }} />
          <span>
            You are viewing templates shared by your Principal account. Only verified Principals can create, edit, or delete templates.
          </span>
        </div>
      )}

      <div className="contract-studio__grid">
        {/* Left Sidebar: Saved Templates */}
        <aside className="contract-studio__sidebar">
          <div className="bulk-workspace__panel-card">
            <div className="bulk-workspace__panel-header">
              <h2 className="bulk-workspace__panel-title">
                <span>Saved Templates</span>
                <span className="bulk-workspace__rail-count">{templates.length}</span>
              </h2>
            </div>

            {templates.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                No contract templates saved yet. Click &ldquo;Load Upward Default Nigerian Tenancy Agreement&rdquo; to start quickly.
              </div>
            ) : (
              <div className="contract-studio__list">
                {templates.map((tpl) => {
                  const isActive = tpl.uuid === selectedUuid;
                  return (
                    <div
                      key={tpl.uuid}
                      role="button"
                      tabIndex={0}
                      className={`contract-studio__item ${isActive ? 'contract-studio__item--active' : ''}`}
                      onClick={() => handleSelectTemplate(tpl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectTemplate(tpl);
                        }
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--dark)' }}>
                          {tpl.name}
                        </span>
                        {canManage && (
                          <button
                            type="button"
                            className="bulk-workspace__icon-btn bulk-workspace__icon-btn--danger"
                            aria-label={`Delete ${tpl.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(tpl);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {tpl.isFile ? 'Uploaded File (PDF/DOCX)' : tpl.type.replace(/_/g, ' ')}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Workspace: Editor & Live Auto-Fill Preview */}
        <section className="bulk-workspace__panel-card" style={{ gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 220px', gap: 12 }}>
            <div>
              <label className="bulk-workspace__label">Template Name</label>
              <input
                type="text"
                className="form-input"
                disabled={!canManage || Boolean(selectedTemplate?.isFile)}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Standard 12-Month Residential Lease"
              />
            </div>
            <div>
              <label className="bulk-workspace__label">Document Type</label>
              <select
                className="form-input"
                disabled={!canManage || Boolean(selectedTemplate?.isFile)}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {TEMPLATE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTemplate?.isFile ? (
            <div style={{ padding: 20, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--dark)' }}>
                Uploaded File Template
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                This template is backed by an uploaded file ({selectedTemplate.content}). File templates are attached as-is to offers. To use dynamic placeholder auto-fill, create an inline text template.
              </p>
              {selectedTemplate.previewUrl && (
                <div>
                  <a
                    href={selectedTemplate.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--secondary"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    <span>Open Uploaded File</span>
                  </a>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Toolbar: Edit vs Live Auto-Fill Preview */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div className="alliance-intent-switch" style={{ maxWidth: 320 }}>
                  <button
                    type="button"
                    className={`alliance-intent-switch__btn ${mode === 'edit' ? 'alliance-intent-switch__btn--active' : ''}`}
                    onClick={() => setMode('edit')}
                  >
                    <Pencil size={13} />
                    <span>Edit Template</span>
                  </button>
                  <button
                    type="button"
                    className={`alliance-intent-switch__btn ${mode === 'preview' ? 'alliance-intent-switch__btn--active' : ''}`}
                    onClick={() => setMode('preview')}
                  >
                    <Eye size={13} />
                    <span>Live Auto-Fill Preview</span>
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handlePrint}
                    disabled={!content.trim()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Printer size={14} />
                    <span>Print / Save PDF</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={handleSave}
                      disabled={saving || !name.trim() || !content.trim()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      {saving ? <Loader2 size={14} className="alliance-settings__spin" /> : <Save size={14} />}
                      <span>{selectedUuid ? 'Save Changes' : 'Save Template'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Dynamic Placeholder Chips */}
              {canManage && mode === 'edit' && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--dark)' }}>
                    Click any field to insert its placeholder at the cursor
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {groupedPlaceholders.map(([category, items]) => (
                      <div key={category} className="contract-studio__chip-group">
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          {category}
                        </span>
                        <div className="contract-studio__chips">
                          {items.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              className="contract-studio__chip"
                              title={`Inserts ${item.token} (e.g. ${item.example})`}
                              onClick={() => handleInsertPlaceholder(item.token)}
                            >
                              <Plus size={11} />
                              <span>{item.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'edit' ? (
                <textarea
                  ref={textareaRef}
                  className="contract-studio__editor"
                  disabled={!canManage}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write your tenancy agreement here and click placeholder chips above to insert dynamic fields like {{tenant_name}}, {{rent_amount}}, and {{total_package}}..."
                />
              ) : (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--forest)', fontWeight: 600, marginBottom: 8 }}>
                    <CheckCircle2 size={14} />
                    <span>Showing sample tenant and property data merged into your template</span>
                  </div>
                  <div className="contract-studio__preview">
                    {previewText || 'Nothing to preview yet.'}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Contract Template"
        message={`Are you sure you want to delete "${deleteTarget?.name || ''}"? Listings using it as their default will be unlinked safely.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete Template'}
        cancelText="Cancel"
        confirmVariant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
