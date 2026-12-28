'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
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
  Upload,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ConfirmationModal, useToast } from '@upward/ui';
import {
  getImportableDocumentAccept,
  importDocumentToHtml,
  type PlaceholderCatalog,
  type UpwardDocumentEditorHandle,
} from '@upward/document-editor';
import '@upward/document-editor/styles/editor.css';
import { request } from '@/lib/api-client';

const UpwardDocumentEditor = dynamic(
  () => import('@upward/document-editor').then((mod) => mod.UpwardDocumentEditor),
  {
    ssr: false,
    loading: () => (
      <div
        className="animate-pulse"
        style={{
          height: 640,
          borderRadius: 12,
          background: 'var(--ivory-dim, #f2f1eb)',
          border: '1px solid var(--border)',
        }}
      />
    ),
  },
);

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
  { value: 'CUSTOM', label: 'Custom Template' },
];

const SAMPLE_PREVIEW_VALUES: Record<string, string> = {
  tenant_name: 'Chinedu Okafor',
  tenant_email: 'chinedu.okafor@example.com',
  tenant_phone: '+234 803 555 0142',
  property_name: 'Lekki Garden Court',
  unit_name: 'Flat 2B',
  property_address: '14 Admiralty Way, Lekki Phase 1, Lagos',
  rent_amount: '₦3,500,000',
  rent_amount_in_words: 'Three Million Five Hundred Thousand Naira Only',
  service_charge: '₦450,000',
  caution_fee: '₦350,000',
  legal_fee: '₦175,000',
  other_fees: '₦100,000',
  total_package: '₦4,575,000',
  total_package_in_words: 'Four Million Five Hundred Seventy Five Thousand Naira Only',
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
  amountinwords: 'rent_amount_in_words',
  rentamountinwords: 'rent_amount_in_words',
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

function isHtmlString(raw: string): boolean {
  return /<\/?(p|div|h[1-6]|table|ul|ol|li|strong|em|br|span)\b[^>]*>/i.test(raw);
}

function sanitizePreviewHtml(raw: string): string {
  return String(raw || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|textarea|select|meta|link)[\s\S]*?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, '');
}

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

function hasMeaningfulContent(html: string): boolean {
  const plain = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return plain.length > 0;
}

export default function ContractTemplatesStudioPage() {
  const toast = useToast();
  const editorRef = useRef<UpwardDocumentEditorHandle | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [defaultTemplate, setDefaultTemplate] = useState<DefaultTemplateDef | null>(null);
  const [placeholders, setPlaceholders] = useState<PlaceholderDef[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState('LEASE_AGREEMENT');
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [deleteTarget, setDeleteTarget] = useState<TemplateRecord | null>(null);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [showPlaceholdersRef, setShowPlaceholdersRef] = useState(false);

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

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      const matchesType = typeFilter === 'ALL' || tpl.type === typeFilter;
      const matchesSearch = !q || tpl.name.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [templates, searchQuery, typeFilter]);

  const groupedPlaceholders = useMemo(() => {
    const map = new Map<string, PlaceholderDef[]>();
    for (const ph of placeholders) {
      const list = map.get(ph.category) || [];
      list.push(ph);
      map.set(ph.category, list);
    }
    return Array.from(map.entries());
  }, [placeholders]);

  const placeholderCatalog = useMemo<PlaceholderCatalog>(() => {
    const catalog: PlaceholderCatalog = {};
    for (const ph of placeholders) {
      if (!catalog[ph.category]) catalog[ph.category] = {};
      catalog[ph.category]![ph.key] = ph.label;
    }
    return catalog;
  }, [placeholders]);

  const previewMerged = useMemo(() => renderPreviewContent(content), [content]);
  const previewIsHtml = useMemo(() => isHtmlString(previewMerged), [previewMerged]);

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
    setContent('<p></p>');
    setMode('edit');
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
    if (mode !== 'edit') {
      setMode('edit');
      setTimeout(() => editorRef.current?.insertText(token), 120);
      return;
    }
    editorRef.current?.insertText(token);
  };

  const runDocxImport = async (file: File) => {
    setImporting(true);
    try {
      const result = await importDocumentToHtml(file);
      setContent(result.html);
      if (!name.trim()) {
        setName(file.name.replace(/\.(docx|doc)$/i, ''));
      }
      setMode('edit');
      toast.success('Word document imported. Review and save when ready.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to import Word document');
    } finally {
      setImporting(false);
    }
  };

  const handleDocxFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (hasMeaningfulContent(content)) {
      setPendingImportFile(file);
      return;
    }
    void runDocxImport(file);
  };

  const handleSave = async () => {
    if (!name.trim() || !hasMeaningfulContent(content)) {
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
    const win = window.open('', '_blank', 'width=880,height=960');
    if (!win) {
      toast.error('Pop-up blocked. Please allow pop-ups to print or save as PDF.');
      return;
    }
    const safeTitle = (name || 'Contract Template').replace(/</g, '&lt;');
    const bodyHtml = previewIsHtml
      ? sanitizePreviewHtml(previewMerged)
      : `<pre style="white-space:pre-wrap;font-family:Inter,sans-serif;font-size:13.5px;margin:0;">${previewMerged
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</pre>`;
    win.document.write(`<!doctype html>
<html><head><title>${safeTitle}</title>
<style>
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; line-height: 1.7; padding: 48px; color: #0a0a0f; max-width: 794px; margin: 0 auto; font-size: 13.5px; }
  h1 { font-size: 20px; margin: 0 0 16px; }
  h2 { font-size: 15px; margin: 20px 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th, td { border: 1px solid #d4d4d8; padding: 8px 10px; }
</style></head><body>${bodyHtml}</body></html>`);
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
      <div className="ds-page-header">
        <div>
          <h1 className="ds-page-title">Contract Studio</h1>
          <p className="ds-page-sub">
            Create reusable tenancy agreements, import Word (.docx) files, and auto-fill tenant and package fields.
          </p>
        </div>
        {canManage && (
          <div className="ds-page-actions">
            <input
              ref={importInputRef}
              type="file"
              accept={getImportableDocumentAccept()}
              style={{ display: 'none' }}
              onChange={handleDocxFileChange}
            />
            <button
              type="button"
              className="ds-neutral-btn"
              disabled={importing}
              onClick={() => importInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>{importing ? 'Importing...' : 'Import .docx'}</span>
            </button>
            <button
              type="button"
              className="ds-neutral-btn"
              onClick={handleNewBlank}
            >
              <Plus size={14} />
              <span>New</span>
            </button>
            <button
              type="button"
              className="ds-neutral-btn"
              onClick={handleLoadDefault}
            >
              <Copy size={14} />
              <span>Default template</span>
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
        {/* Left Sidebar: Searchable Templates + Quick Placeholder Chips */}
        <aside className="contract-studio__sidebar">
          <div className="bulk-workspace__panel-card">
            <div className="bulk-workspace__panel-header">
              <h2 className="bulk-workspace__panel-title">
                <span>Saved Templates</span>
                <span className="bulk-workspace__rail-count">{templates.length}</span>
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  color="var(--text-muted)"
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: 32, fontSize: 12.5, height: 36 }}
                  placeholder="Search templates..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <select
                className="form-input"
                style={{ fontSize: 12.5, height: 36 }}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="ALL">All Types</option>
                {TEMPLATE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {filteredTemplates.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {templates.length === 0
                  ? 'No contract templates saved yet. Load the default Nigerian Tenancy Agreement or import a .docx file to start.'
                  : 'No templates match your filter.'}
              </div>
            ) : (
              <div className="contract-studio__list">
                {filteredTemplates.map((tpl) => {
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

          {canManage && !selectedTemplate?.isFile && groupedPlaceholders.length > 0 && (
            <div className="bulk-workspace__panel-card" style={{ gap: 10 }}>
              <button
                type="button"
                className="ds-disclosure-btn"
                aria-expanded={showPlaceholdersRef}
                onClick={() => setShowPlaceholdersRef((v) => !v)}
              >
                <div className="ds-disclosure-btn__left">
                  <span style={{ fontSize: 12.5, fontWeight: 650, color: 'var(--dark)' }}>
                    Placeholder chips
                  </span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    Also available in editor toolbar
                  </span>
                </div>
                {showPlaceholdersRef ? <ChevronUp size={15} color="var(--text-muted)" /> : <ChevronDown size={15} color="var(--text-muted)" />}
              </button>
              {showPlaceholdersRef && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                  {groupedPlaceholders.map(([category, items]) => (
                    <div key={category} className="contract-studio__chip-group">
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: 'var(--text-muted)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {category}
                      </span>
                      <div className="contract-studio__chips">
                        {items.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            className="ds-chip"
                            style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}
                            title={`Inserts ${item.token} (e.g. ${item.example})`}
                            onClick={() => handleInsertPlaceholder(item.token)}
                          >
                            <Plus size={10} />
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Right Workspace: Shared A4 Canvas Editor & Live Auto-Fill Preview */}
        <section className="bulk-workspace__panel-card" style={{ gap: 16 }}>
          <div className="ds-grid-2">
            <div className="ds-field">
              <label className="ds-label">Template Name</label>
              <input
                type="text"
                className="form-input"
                disabled={!canManage || Boolean(selectedTemplate?.isFile)}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Standard 12-Month Residential Lease"
              />
            </div>
            <div className="ds-field">
              <label className="ds-label">Document Type</label>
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
            <div
              style={{
                padding: 20,
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--dark)' }}>
                Uploaded File Template
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                This template is backed by an uploaded file ({selectedTemplate.content}). File templates are attached as-is to offers. To use dynamic placeholder auto-fill, create a template in the editor or import a .docx file.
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div className="alliance-intent-switch" style={{ maxWidth: 320 }}>
                  <button
                    type="button"
                    className={`alliance-intent-switch__btn ${mode === 'edit' ? 'alliance-intent-switch__btn--active' : ''}`}
                    onClick={() => setMode('edit')}
                  >
                    <Pencil size={13} />
                    <span>Edit Document</span>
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
                    disabled={!hasMeaningfulContent(content)}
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
                      disabled={saving || !name.trim() || !hasMeaningfulContent(content)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      {saving ? <Loader2 size={14} className="alliance-settings__spin" /> : <Save size={14} />}
                      <span>{selectedUuid ? 'Save Changes' : 'Save Template'}</span>
                    </button>
                  )}
                </div>
              </div>

              {mode === 'edit' ? (
                <UpwardDocumentEditor
                  ref={editorRef}
                  value={content}
                  onChange={setContent}
                  mode="document"
                  height={680}
                  disabled={!canManage}
                  defaultFont="Inter"
                  placeholders={placeholderCatalog}
                  placeholderSyntax="mustache"
                  autosaveKey={`alliance_tpl_${selectedUuid || 'draft'}`}
                  placeholder="Write your tenancy agreement here or click Load Default Nigerian Tenancy Agreement..."
                  onError={(msg) => toast.error(msg)}
                />
              ) : (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                      color: 'var(--forest)',
                      fontWeight: 600,
                      marginBottom: 8,
                    }}
                  >
                    <CheckCircle2 size={14} />
                    <span>Showing sample tenant, property, and package data merged into your template</span>
                  </div>
                  <div
                    style={{
                      background: 'var(--ivory-dim)',
                      padding: '24px 16px',
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div
                      className="contract-studio__preview"
                      style={{
                        maxWidth: 794,
                        margin: '0 auto',
                        boxShadow: 'var(--shadow-md)',
                        fontFamily: 'var(--font-main, Inter, sans-serif)',
                        whiteSpace: previewIsHtml ? 'normal' : 'pre-wrap',
                      }}
                    >
                      {previewIsHtml ? (
                        <div
                          dangerouslySetInnerHTML={{
                            __html: sanitizePreviewHtml(previewMerged),
                          }}
                        />
                      ) : (
                        previewMerged || 'Nothing to preview yet.'
                      )}
                    </div>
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

      <ConfirmationModal
        isOpen={Boolean(pendingImportFile)}
        title="Replace Current Template?"
        message={`Importing "${pendingImportFile?.name || ''}" will replace the content currently in the editor. Continue?`}
        confirmLabel="Replace & Import"
        cancelText="Cancel"
        confirmVariant="primary"
        isLoading={importing}
        onConfirm={() => {
          const file = pendingImportFile;
          setPendingImportFile(null);
          if (file) void runDocxImport(file);
        }}
        onCancel={() => setPendingImportFile(null)}
      />
    </div>
  );
}
