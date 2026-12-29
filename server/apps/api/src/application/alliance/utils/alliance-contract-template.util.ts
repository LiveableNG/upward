/* eslint-disable @typescript-eslint/no-explicit-any */

export interface AllianceContractPlaceholderDef {
  key: string;
  token: string;
  label: string;
  category: 'Tenant' | 'Property' | 'Financials' | 'Dates' | 'Manager & Landlord';
  example: string;
}

export const ALLIANCE_CONTRACT_PLACEHOLDERS: AllianceContractPlaceholderDef[] = [
  // Tenant
  { key: 'tenant_name', token: '{{tenant_name}}', label: 'Tenant Name', category: 'Tenant', example: 'Chinedu Okafor' },
  { key: 'tenant_email', token: '{{tenant_email}}', label: 'Tenant Email', category: 'Tenant', example: 'chinedu@example.com' },
  { key: 'tenant_phone', token: '{{tenant_phone}}', label: 'Tenant Phone', category: 'Tenant', example: '+234 803 000 0000' },

  // Property
  { key: 'property_name', token: '{{property_name}}', label: 'Property Name', category: 'Property', example: 'Lekki Garden Court' },
  { key: 'unit_name', token: '{{unit_name}}', label: 'Unit / Apartment', category: 'Property', example: 'Flat 2B' },
  { key: 'property_address', token: '{{property_address}}', label: 'Property Address', category: 'Property', example: '14 Admiralty Way, Lekki Phase 1, Lagos' },

  // Financials
  { key: 'rent_amount', token: '{{rent_amount}}', label: 'Annual Rent', category: 'Financials', example: '₦3,500,000' },
  { key: 'rent_amount_in_words', token: '{{rent_amount_in_words}}', label: 'Rent in Words', category: 'Financials', example: 'Three Million Five Hundred Thousand Naira Only' },
  { key: 'service_charge', token: '{{service_charge}}', label: 'Service Charge', category: 'Financials', example: '₦450,000' },
  { key: 'caution_fee', token: '{{caution_fee}}', label: 'Caution Fee', category: 'Financials', example: '₦350,000' },
  { key: 'legal_fee', token: '{{legal_fee}}', label: 'Legal / Agreement Fee', category: 'Financials', example: '₦175,000' },
  { key: 'other_fees', token: '{{other_fees}}', label: 'Other Fees', category: 'Financials', example: '₦100,000' },
  { key: 'total_package', token: '{{total_package}}', label: 'Total Package', category: 'Financials', example: '₦4,575,000' },
  { key: 'total_package_in_words', token: '{{total_package_in_words}}', label: 'Total Package in Words', category: 'Financials', example: 'Four Million Five Hundred Seventy Five Thousand Naira Only' },

  // Dates
  { key: 'lease_start_date', token: '{{lease_start_date}}', label: 'Lease Start Date', category: 'Dates', example: '1 February 2027' },
  { key: 'lease_end_date', token: '{{lease_end_date}}', label: 'Lease End Date', category: 'Dates', example: '31 January 2028' },
  { key: 'tenancy_duration', token: '{{tenancy_duration}}', label: 'Tenancy Duration', category: 'Dates', example: '12 months' },
  { key: 'date', token: '{{date}}', label: 'Agreement Date', category: 'Dates', example: '28 December 2026' },

  // Manager & Landlord
  { key: 'landlord_name', token: '{{landlord_name}}', label: 'Landlord / Owner Name', category: 'Manager & Landlord', example: 'Prime Estates Limited' },
  { key: 'pm_company_name', token: '{{pm_company_name}}', label: 'Management Company', category: 'Manager & Landlord', example: 'Prime Estates Limited' },
  { key: 'pm_email', token: '{{pm_email}}', label: 'Manager Email', category: 'Manager & Landlord', example: 'leasing@primeestates.ng' },
  { key: 'pm_phone', token: '{{pm_phone}}', label: 'Manager Phone', category: 'Manager & Landlord', example: '+234 809 000 0000' },
];

export const DEFAULT_NIGERIAN_TENANCY_TEMPLATE = {
  name: 'Standard Nigerian Residential Tenancy Agreement',
  type: 'LEASE_AGREEMENT',
  content: `<h1 style="text-align:center;">RESIDENTIAL TENANCY AGREEMENT</h1>
<p><strong>THIS TENANCY AGREEMENT</strong> is made this <strong>{{date}}</strong></p>

<h2>BETWEEN</h2>
<p><strong>{{landlord_name}}</strong> (represented by {{pm_company_name}}, Email: {{pm_email}}, Phone: {{pm_phone}}), hereinafter referred to as the <strong>"LANDLORD"</strong> (which expression shall where the context so admits include its successors-in-title and assigns) of the ONE PART;</p>

<h2>AND</h2>
<p><strong>{{tenant_name}}</strong> (Email: {{tenant_email}}, Phone: {{tenant_phone}}), hereinafter referred to as the <strong>"TENANT"</strong> (which expression shall where the context so admits include his or her heirs, personal representatives, and permitted assigns) of the OTHER PART.</p>

<h2>1. PREMISES</h2>
<p>The Landlord agrees to let and the Tenant agrees to take the residential apartment known as <strong>{{unit_name}}</strong> at <strong>{{property_name}}</strong>, situated at <strong>{{property_address}}</strong> (the "Premises"), together with the fixtures and fittings therein, for residential use only.</p>

<h2>2. TERM AND COMMENCEMENT</h2>
<p>This Tenancy shall be for a fixed term of <strong>{{tenancy_duration}}</strong>, commencing on <strong>{{lease_start_date}}</strong> and expiring on <strong>{{lease_end_date}}</strong>. Any renewal shall be by mutual written agreement of the parties prior to expiry.</p>

<h2>3. RENT AND TOTAL PACKAGE BREAKDOWN</h2>
<p>The Tenant agrees to pay the Total Package sum summarized below in advance before taking possession:</p>
<table border="1" cellpadding="8" cellspacing="0" style="width:100%;border-collapse:collapse;margin:12px 0;">
  <thead>
    <tr style="background:#f2f1eb;">
      <th style="text-align:left;">Component</th>
      <th style="text-align:right;">Amount</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Base Annual Rent</td><td style="text-align:right;">{{rent_amount}}</td></tr>
    <tr><td>Service Charge</td><td style="text-align:right;">{{service_charge}}</td></tr>
    <tr><td>Refundable Caution Fee</td><td style="text-align:right;">{{caution_fee}}</td></tr>
    <tr><td>Legal / Agreement Fee</td><td style="text-align:right;">{{legal_fee}}</td></tr>
    <tr><td>Other Applicable Fees</td><td style="text-align:right;">{{other_fees}}</td></tr>
    <tr style="font-weight:700;background:#faf9f5;"><td>Total Package Payable</td><td style="text-align:right;">{{total_package}}</td></tr>
  </tbody>
</table>
<p>Total Package in words: <strong>{{total_package_in_words}}</strong> (Annual Rent in words: {{rent_amount_in_words}}).</p>
<p>All payments made through Upward Pay shall be duly receipted and recorded as conclusive evidence of payment. The Caution Fee shall be refunded to the Tenant within thirty (30) days after vacant possession is yielded, less any documented cost of repairing damage beyond fair wear and tear or settling unpaid utility bills.</p>

<h2>4. TENANT COVENANTS</h2>
<ol>
  <li>To pay all agreed rent, service charges, and utility bills (including electricity, water, waste disposal, and estate dues) promptly as they fall due.</li>
  <li>To use the Premises strictly for lawful residential purposes and not to cause nuisance or annoyance to neighbouring occupants.</li>
  <li>To keep the interior of the Premises, fixtures, and fittings in good, tenantable repair (fair wear and tear excepted).</li>
  <li>Not to sublet, assign, or part with possession of the Premises or any part thereof without the prior written consent of the Landlord or {{pm_company_name}}.</li>
  <li>Not to carry out structural alterations without prior written consent.</li>
  <li>To permit the Landlord or authorized representatives of {{pm_company_name}} to inspect the Premises at reasonable times upon giving at least forty-eight (48) hours notice, except in emergencies.</li>
</ol>

<h2>5. LANDLORD AND MANAGER COVENANTS</h2>
<ol>
  <li>That the Tenant, paying the agreed rent and observing the covenants herein, shall peaceably hold and enjoy the Premises without unlawful interruption.</li>
  <li>To maintain the external structure, roof, and main structural elements of the building in good repair, provided damage was not caused by the Tenant's negligence.</li>
  <li>To keep any common areas managed under the Service Charge clean, safe, and operational.</li>
</ol>

<h2>6. MAINTENANCE, TERMINATION, AND NOTICE</h2>
<p>Either party seeking not to renew this Tenancy at expiry shall give written notice in accordance with the applicable Tenancy Law of the State in which the Premises is located. Upon termination or expiry, the Tenant shall yield up vacant possession peacefully in good condition and return all keys and access cards to {{pm_company_name}}.</p>

<h2>7. DISPUTE RESOLUTION AND GOVERNING LAW</h2>
<p>This Agreement shall be governed by and construed in accordance with the laws of the Federal Republic of Nigeria and the applicable Tenancy Law of the State where the Premises is situated. The parties shall first attempt to resolve any dispute amicably within fourteen (14) days before resorting to mediation or a court of competent jurisdiction.</p>

<p><strong>IN WITNESS WHEREOF</strong> the parties have electronically or physically executed this Agreement on the date first written above.</p>

<table style="width:100%;border-collapse:collapse;margin-top:20px;">
  <tr>
    <td style="width:50%;vertical-align:top;padding-right:16px;">
      <p><strong>SIGNED FOR AND ON BEHALF OF THE LANDLORD:</strong></p>
      <p>Name: {{pm_company_name}}<br/>Email: {{pm_email}}<br/>Date: {{date}}</p>
    </td>
    <td style="width:50%;vertical-align:top;padding-left:16px;">
      <p><strong>SIGNED BY THE TENANT:</strong></p>
      <p>Name: {{tenant_name}}<br/>Email: {{tenant_email}}<br/>Date: {{date}}</p>
    </td>
  </tr>
</table>`,
};

export interface AllianceContractMergeContext {
  tenantName?: string | null;
  tenantEmail?: string | null;
  tenantPhone?: string | null;
  propertyName?: string | null;
  unitName?: string | null;
  propertyAddress?: string | null;
  rentAmount?: number | null;
  serviceCharge?: number | null;
  cautionFee?: number | null;
  legalFee?: number | null;
  otherFees?: number | null;
  totalPackage?: number | null;
  currency?: string | null;
  leaseStartDate?: Date | string | null;
  leaseEndDate?: Date | string | null;
  tenancyDurationMonths?: number | null;
  agreementDate?: Date | string | null;
  landlordName?: string | null;
  pmCompanyName?: string | null;
  pmEmail?: string | null;
  pmPhone?: string | null;
}

const PLACEHOLDER_LABEL_MAP = new Map<string, string>(
  ALLIANCE_CONTRACT_PLACEHOLDERS.map((p) => [p.key, p.label]),
);

const LEGACY_BRACKET_ALIASES: Record<string, string> = {
  'tenant name': 'tenant_name',
  tenantname: 'tenant_name',
  'tenant email': 'tenant_email',
  tenantemail: 'tenant_email',
  'tenant phone': 'tenant_phone',
  tenantphone: 'tenant_phone',
  'property name': 'property_name',
  propertyname: 'property_name',
  'unit name': 'unit_name',
  unitname: 'unit_name',
  'property address': 'property_address',
  propertyaddress: 'property_address',
  address: 'property_address',
  'rent amount': 'rent_amount',
  rentamount: 'rent_amount',
  rent: 'rent_amount',
  amountinwords: 'rent_amount_in_words',
  'amount in words': 'rent_amount_in_words',
  rentamountinwords: 'rent_amount_in_words',
  'rent amount in words': 'rent_amount_in_words',
  'service charge': 'service_charge',
  servicecharge: 'service_charge',
  'caution fee': 'caution_fee',
  cautionfee: 'caution_fee',
  'legal fee': 'legal_fee',
  legalfee: 'legal_fee',
  'other fees': 'other_fees',
  otherfees: 'other_fees',
  'total amount': 'total_package',
  totalamount: 'total_package',
  'total package': 'total_package',
  totalpackage: 'total_package',
  totalpackageinwords: 'total_package_in_words',
  'total package in words': 'total_package_in_words',
  'lease start date': 'lease_start_date',
  leasestartdate: 'lease_start_date',
  'start date': 'lease_start_date',
  'lease end date': 'lease_end_date',
  leaseenddate: 'lease_end_date',
  'end date': 'lease_end_date',
  'lease duration': 'tenancy_duration',
  leaseduration: 'tenancy_duration',
  'tenancy duration': 'tenancy_duration',
  date: 'date',
  today: 'date',
  'agreement date': 'date',
  'landlord name': 'landlord_name',
  landlordname: 'landlord_name',
  'company name': 'pm_company_name',
  companyname: 'pm_company_name',
  'manager name': 'pm_company_name',
  managername: 'pm_company_name',
  'company email': 'pm_email',
  companyemail: 'pm_email',
  'manager email': 'pm_email',
  'company phone': 'pm_phone',
  companyphone: 'pm_phone',
  'manager phone': 'pm_phone',
};

const S3_KEY_PREFIXES = [
  'pm-docs/',
  'pm-documents/',
  'templates/',
  'documents/',
  'alliance/',
  'uploads/',
];

/**
 * Checks whether a document template's `content` points to an editable HTML template
 * stored in S3 (e.g. `pm-docs/templates/pm_2/<uuid>.html` saved by Upward PM).
 */
export function isS3HtmlTemplateKey(content?: string | null): boolean {
  const trimmed = String(content || '').trim();
  if (!trimmed) return false;
  if (trimmed.includes('\n')) return false;
  if (trimmed.startsWith('<') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return false;
  }
  const hasKnownPrefix = S3_KEY_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
  return hasKnownPrefix && /\.(html|htm)$/i.test(trimmed);
}

/**
 * Checks whether a document template's `content` points to a non-HTML uploaded S3 file key
 * (e.g. `.pdf`, `.docx`, `.doc`, or another binary key under a known S3 prefix).
 */
export function isBinaryS3DocumentKey(content?: string | null): boolean {
  const trimmed = String(content || '').trim();
  if (!trimmed) return false;
  if (trimmed.includes('\n')) return false;
  if (trimmed.startsWith('<') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return false;
  }
  if (isS3HtmlTemplateKey(trimmed)) return false;
  return (
    S3_KEY_PREFIXES.some((prefix) => trimmed.startsWith(prefix)) ||
    /\.(pdf|docx|doc)$/i.test(trimmed)
  );
}

/**
 * Checks whether a document template's `content` points to an uploaded S3 key
 * (either editable HTML or binary document) rather than inline mergeable text.
 */
export function isS3DocumentTemplateKey(content?: string | null): boolean {
  return isS3HtmlTemplateKey(content) || isBinaryS3DocumentKey(content);
}

function formatMoney(amount: number | null | undefined, currency?: string | null): string {
  const num = Number(amount ?? 0);
  const symbol = !currency || currency.toUpperCase() === 'NGN' ? '₦' : `${currency.toUpperCase()} `;
  if (!Number.isFinite(num) || num <= 0) {
    return `${symbol}0`;
  }
  return `${symbol}${Math.round(num).toLocaleString('en-NG')}`;
}

export function numberToWords(value: number): string {
  const num = Math.floor(Math.abs(Number(value) || 0));
  if (num === 0) return 'Zero';

  const small = [
    'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const scales = [
    { value: 1_000_000_000_000, label: 'Trillion' },
    { value: 1_000_000_000, label: 'Billion' },
    { value: 1_000_000, label: 'Million' },
    { value: 1_000, label: 'Thousand' },
  ];

  const underThousand = (n: number): string => {
    const parts: string[] = [];
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    if (hundreds > 0) parts.push(`${small[hundreds]} Hundred`);
    if (rem > 0) {
      if (rem < 20) parts.push(small[rem] ?? '');
      else {
        const t = Math.floor(rem / 10);
        const o = rem % 10;
        parts.push(o > 0 ? `${tens[t] ?? ''} ${small[o] ?? ''}`.trim() : (tens[t] ?? ''));
      }
    }
    return parts.join(' ');
  };

  let remaining = num;
  const parts: string[] = [];
  for (const scale of scales) {
    if (remaining >= scale.value) {
      const count = Math.floor(remaining / scale.value);
      parts.push(`${underThousand(count)} ${scale.label}`);
      remaining %= scale.value;
    }
  }
  if (remaining > 0) parts.push(underThousand(remaining));
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function formatAmountInWords(amount: number | null | undefined, currency?: string | null): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '';
  const unit = !currency || currency.toUpperCase() === 'NGN' ? 'Naira' : currency.toUpperCase();
  return `${numberToWords(Math.round(num))} ${unit} Only`;
}

export function stripHtmlToExcerpt(content: string | null | undefined, maxLen = 400): string {
  const raw = String(content || '');
  if (!raw) return '';
  const plain = raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';
  return plain.length > maxLen ? `${plain.slice(0, maxLen).trim()}...` : plain;
}

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function computeLeaseEndDate(
  start: Date | string | null | undefined,
  durationMonths: number | null | undefined,
): Date | null {
  if (!start || !durationMonths || durationMonths <= 0) return null;
  const d = start instanceof Date ? new Date(start.getTime()) : new Date(start);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + durationMonths);
  d.setDate(d.getDate() - 1);
  return d;
}

/**
 * Merges both `{{snake_case}}` placeholders and legacy `[Bracket]` placeholders
 * case-insensitively. Tracks any recognized placeholders that had no value supplied.
 */
export function mergeAllianceContractPlaceholders(
  templateContent: string,
  ctx: AllianceContractMergeContext,
): { content: string; missingFields: string[] } {
  const rawContent = String(templateContent || '');
  if (!rawContent || isS3DocumentTemplateKey(rawContent)) {
    return { content: rawContent, missingFields: [] };
  }

  const durationMonths =
    ctx.tenancyDurationMonths && ctx.tenancyDurationMonths > 0
      ? Math.round(ctx.tenancyDurationMonths)
      : 12;

  const computedEnd =
    ctx.leaseEndDate ?? computeLeaseEndDate(ctx.leaseStartDate, durationMonths);

  const values: Record<string, string> = {
    tenant_name: String(ctx.tenantName || '').trim(),
    tenant_email: String(ctx.tenantEmail || '').trim(),
    tenant_phone: String(ctx.tenantPhone || '').trim(),
    property_name: String(ctx.propertyName || '').trim(),
    unit_name: String(ctx.unitName || '').trim(),
    property_address: String(ctx.propertyAddress || '').trim(),
    rent_amount: ctx.rentAmount != null ? formatMoney(ctx.rentAmount, ctx.currency) : '',
    rent_amount_in_words: formatAmountInWords(ctx.rentAmount, ctx.currency),
    service_charge: formatMoney(ctx.serviceCharge ?? 0, ctx.currency),
    caution_fee: formatMoney(ctx.cautionFee ?? 0, ctx.currency),
    legal_fee: formatMoney(ctx.legalFee ?? 0, ctx.currency),
    other_fees: formatMoney(ctx.otherFees ?? 0, ctx.currency),
    total_package:
      ctx.totalPackage != null ? formatMoney(ctx.totalPackage, ctx.currency) : '',
    total_package_in_words: formatAmountInWords(ctx.totalPackage, ctx.currency),
    lease_start_date: formatDate(ctx.leaseStartDate),
    lease_end_date: formatDate(computedEnd),
    tenancy_duration: `${durationMonths} ${durationMonths === 1 ? 'month' : 'months'}`,
    date: formatDate(ctx.agreementDate ?? new Date()),
    landlord_name: String(ctx.landlordName || ctx.pmCompanyName || '').trim(),
    pm_company_name: String(ctx.pmCompanyName || ctx.landlordName || '').trim(),
    pm_email: String(ctx.pmEmail || '').trim(),
    pm_phone: String(ctx.pmPhone || '').trim(),
  };

  const missingSet = new Set<string>();

  const resolveKey = (key: string): string => {
    const val = values[key];
    if (val) return val;
    const label = PLACEHOLDER_LABEL_MAP.get(key) || key;
    missingSet.add(key);
    return `[Pending: ${label}]`;
  };

  // 1. Replace {{snake_case}} tokens
  let merged = rawContent.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, rawKey: string) => {
    const key = rawKey.toLowerCase();
    if (key in values) {
      return resolveKey(key);
    }
    return match;
  });

  // 2. Replace legacy [Bracket] tokens (case-insensitive)
  merged = merged.replace(/\[([a-zA-Z][a-zA-Z0-9 ]{1,30})\]/g, (match, rawLabel: string) => {
    const normalized = rawLabel.trim().replace(/\s+/g, ' ').toLowerCase();
    const mappedKey = LEGACY_BRACKET_ALIASES[normalized];
    if (!mappedKey) {
      return match;
    }
    return resolveKey(mappedKey);
  });

  return {
    content: merged,
    missingFields: Array.from(missingSet),
  };
}

/**
 * Computes categorized fee totals from line items for contract merging.
 */
export function summarizeOfferFeeCategories(
  items: Array<{ category?: string; amount?: number }>,
): {
  serviceCharge: number;
  cautionFee: number;
  legalFee: number;
  otherFees: number;
} {
  let serviceCharge = 0;
  let cautionFee = 0;
  let legalFee = 0;
  let otherFees = 0;

  for (const item of items || []) {
    const amount = Number(item?.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const cat = String(item?.category || '').toUpperCase();
    if (cat === 'SERVICE_CHARGE') serviceCharge += amount;
    else if (cat === 'CAUTION') cautionFee += amount;
    else if (cat === 'LEGAL') legalFee += amount;
    else if (cat === 'OTHER') otherFees += amount;
  }

  return { serviceCharge, cautionFee, legalFee, otherFees };
}
