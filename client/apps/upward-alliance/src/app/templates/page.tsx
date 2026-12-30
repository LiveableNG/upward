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
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Upload,
  Search,
  FileText,
} from 'lucide-react';
import { ConfirmationModal, useToast } from '@upward/ui';
import {
  documentChrome,
  getImportableDocumentAccept,
  importDocumentToHtml,
  type EditorChromeConfig,
  type PlaceholderCatalog,
  type SaveSignatureInput,
  type SignatureBlock,
  type SignatureSource,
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
          background: 'var(--ivory-dim, #f2f1eb)',
        }}
      />
    ),
  },
);

const ALLIANCE_EDITOR_CHROME: EditorChromeConfig = {
  ...documentChrome,
  toolbar: documentChrome.toolbar.filter((item) => item !== 'print'),
};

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
  storageKey?: string | null;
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
  { value: 'RENT_REVIEW', label: 'Rent Review' },
  { value: 'RENT_RENEWAL', label: 'Rent Renewal' },
  { value: 'EVICTION_NOTICE', label: 'Eviction Notice' },
  { value: 'CUSTOM', label: 'Custom Template' },
];

const TEMPLATE_TYPE_LABELS = new Map<string, string>(
  TEMPLATE_TYPES.map((t) => [t.value, t.label]),
);

function formatTemplateTypeLabel(value: string): string {
  const known = TEMPLATE_TYPE_LABELS.get(value);
  if (known) return known;
  return String(value || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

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
          setMode(found.isFile ? 'preview' : 'edit');
          return;
        }
      }

      if (!selectedUuid && data.templates?.length > 0) {
        const first = data.templates[0]!;
        setSelectedUuid(first.uuid);
        setName(first.name);
        setType(first.type || 'LEASE_AGREEMENT');
        setContent(first.content || '');
        setMode(first.isFile ? 'preview' : 'edit');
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

  const placeholderCatalog = useMemo<PlaceholderCatalog>(() => {
    const catalog: PlaceholderCatalog = {};
    for (const ph of placeholders) {
      if (!catalog[ph.category]) catalog[ph.category] = {};
      catalog[ph.category]![ph.key] = ph.label;
    }
    return catalog;
  }, [placeholders]);

  const mapSignatureRecord = (sig: any): SignatureBlock => {
    if (sig.type === 'digital') {
      return {
        id: String(sig.id),
        name: sig.name || 'Digital Signature',
        isDefault: Boolean(sig.isDefault),
        html: sig.content || '',
      };
    }
    const rawUrl = String(sig.fileUrl || '');
    const safeAlt = String(sig.name || 'Signature').replace(/"/g, '&quot;');
    return {
      id: String(sig.id),
      name: sig.name || 'Signature',
      isDefault: Boolean(sig.isDefault),
      html: `<img src="${rawUrl}" alt="${safeAlt}" width="180" height="60" style="max-height:60px;width:auto;" />`,
    };
  };

  const signatureSource = useMemo<SignatureSource>(
    () => ({
      load: async () => {
        const res = await request<{ data?: { signatures?: any[] } }>('/pm/alliance/signatures');
        const list = res?.data?.signatures || [];
        return list.map(mapSignatureRecord);
      },
      save: async (input: SaveSignatureInput) => {
        if (input.type === 'digital') {
          const res = await request<{ data: any }>('/pm/alliance/signatures', {
            method: 'POST',
            body: JSON.stringify({
              name: input.name,
              type: 'digital',
              content: input.content,
            }),
          });
          toast.success('Signature saved and ready to reuse across Upward PM and Alliance');
          return mapSignatureRecord(res.data);
        }

        const uploadRes = await request<{ data: { fileKey: string } }>(
          '/pm/alliance/signatures/upload',
          {
            method: 'POST',
            body: JSON.stringify({
              base64Data: input.base64Data,
              contentType: input.contentType,
            }),
          },
        );
        const saveRes = await request<{ data: any }>('/pm/alliance/signatures', {
          method: 'POST',
          body: JSON.stringify({
            name: input.name,
            type: input.type,
            fileKey: uploadRes.data.fileKey,
          }),
        });
        toast.success('Signature saved and ready to reuse across Upward PM and Alliance');
        return mapSignatureRecord(saveRes.data);
      },
    }),
    [toast],
  );

  const hasCustomTypeOption = Boolean(type && !TEMPLATE_TYPE_LABELS.has(type));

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
            Create, import, and manage reusable tenancy agreements with auto-fill placeholders.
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
            {!selectedTemplate?.isFile && (
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleSave}
                disabled={saving || !name.trim() || !hasMeaningfulContent(content)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 36,
                  padding: '0 16px',
                  fontSize: 13,
                }}
              >
                {saving ? <Loader2 size={14} className="alliance-settings__spin" /> : <Save size={14} />}
                <span>{selectedUuid ? 'Save changes' : 'Save template'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!canManage && (
        <div
          className="ds-sheet"
          style={{
            padding: '12px 16px',
            marginBottom: 16,
            background: '#fff7ed',
            borderColor: '#fed7aa',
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

      <div className="contract-studio__layout">
        <aside className="ds-sheet contract-studio__rail">
          <div className="contract-studio__rail-head">
            <span className="contract-studio__rail-title">Templates</span>
            <span className="contract-studio__rail-count">{templates.length}</span>
          </div>

          <div className="contract-studio__rail-filters">
            <div className="contract-studio__search">
              <Search size={13} color="var(--text-muted)" className="contract-studio__search-icon" />
              <input
                type="text"
                className="form-input contract-studio__search-input"
                placeholder="Search templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              className="form-input contract-studio__filter-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">All types</option>
              {TEMPLATE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="contract-studio__list">
            {filteredTemplates.length === 0 ? (
              <div className="contract-studio__empty">
                {templates.length === 0
                  ? 'No templates saved yet. Use the Nigerian tenancy starter or import a .docx file.'
                  : 'No templates match your filter.'}
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const isActive = tpl.uuid === selectedUuid;
                return (
                  <div
                    key={tpl.uuid}
                    className={`contract-studio__row ${isActive ? 'contract-studio__row--active' : ''}`}
                  >
                    <button
                      type="button"
                      className="contract-studio__row-select"
                      onClick={() => handleSelectTemplate(tpl)}
                    >
                      <span className="contract-studio__row-name">{tpl.name}</span>
                      <span className="contract-studio__row-meta">
                        {tpl.isFile ? 'Uploaded file' : formatTemplateTypeLabel(tpl.type)}
                      </span>
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        className="contract-studio__row-delete"
                        aria-label={`Delete ${tpl.name}`}
                        onClick={() => setDeleteTarget(tpl)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {canManage && defaultTemplate && (
            <div className="contract-studio__rail-foot">
              <button
                type="button"
                className="contract-studio__starter-btn"
                onClick={handleLoadDefault}
              >
                <FileText size={13} />
                <span>Use Nigerian tenancy starter</span>
              </button>
            </div>
          )}
        </aside>

        <section className="ds-sheet contract-studio__canvas-sheet">
          <div className="contract-studio__doc-bar">
            <div className="contract-studio__doc-fields">
              <input
                type="text"
                aria-label="Template Name"
                className="form-input contract-studio__doc-name"
                disabled={!canManage || Boolean(selectedTemplate?.isFile)}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Template name (e.g., Standard 12-Month Lease)"
              />
              <select
                aria-label="Document Type"
                className="form-input contract-studio__doc-type"
                disabled={!canManage || Boolean(selectedTemplate?.isFile)}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {TEMPLATE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
                {hasCustomTypeOption && (
                  <option value={type}>{formatTemplateTypeLabel(type)}</option>
                )}
              </select>
            </div>

            {!selectedTemplate?.isFile && (
              <div className="contract-studio__doc-actions">
                <div className="ds-subtabs" role="tablist" aria-label="Document view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'edit'}
                    className={`ds-subtabs__btn ${mode === 'edit' ? 'ds-subtabs__btn--active' : ''}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    onClick={() => setMode('edit')}
                  >
                    <Pencil size={12} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'preview'}
                    className={`ds-subtabs__btn ${mode === 'preview' ? 'ds-subtabs__btn--active' : ''}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    onClick={() => setMode('preview')}
                  >
                    <Eye size={12} />
                    <span>Preview</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="ds-neutral-btn"
                  style={{ height: 34, padding: '0 12px', fontSize: 12.5 }}
                  onClick={handlePrint}
                  disabled={!hasMeaningfulContent(content)}
                >
                  <Printer size={13} />
                  <span>Print</span>
                </button>
              </div>
            )}
          </div>

          {selectedTemplate?.isFile ? (
            <div className="ds-section">
              <div className="ds-section__header">
                <div>
                  <h2 className="ds-section__title">Uploaded file template</h2>
                  <p className="ds-section__sub">
                    This template is stored as an uploaded document ({selectedTemplate.storageKey || selectedTemplate.content}). File templates are attached directly to offers. To use auto-fill placeholders, create a new template or import a .docx file.
                  </p>
                </div>
              </div>
              {selectedTemplate.previewUrl && (
                <div>
                  <a
                    href={selectedTemplate.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ds-neutral-btn"
                  >
                    <ExternalLink size={14} />
                    <span>Open uploaded file</span>
                  </a>
                </div>
              )}
            </div>
          ) : mode === 'edit' ? (
            <div className="contract-studio__editor-wrap">
              <UpwardDocumentEditor
                ref={editorRef}
                className="upward-doc-editor--embedded"
                value={content}
                onChange={setContent}
                mode="document"
                chrome={ALLIANCE_EDITOR_CHROME}
                height="100%"
                disabled={!canManage}
                defaultFont="Inter"
                placeholders={placeholderCatalog}
                placeholderSyntax="mustache"
                signatures={signatureSource}
                autosaveKey={`alliance_tpl_${selectedUuid || 'draft'}`}
                placeholder="Write your tenancy agreement here or load the Nigerian tenancy starter..."
                onError={(msg) => toast.error(msg)}
              />
            </div>
          ) : (
            <div className="contract-studio__preview-wrap">
              <div className="contract-studio__preview-banner">
                <CheckCircle2 size={13} />
                <span>Sample tenant, property, and package details applied</span>
              </div>
              <div className="contract-studio__preview-desk">
                <div
                  className="contract-studio__preview-paper"
                  style={{ whiteSpace: previewIsHtml ? 'normal' : 'pre-wrap' }}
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
