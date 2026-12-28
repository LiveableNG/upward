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
  { key: 'service_charge', token: '{{service_charge}}', label: 'Service Charge', category: 'Financials', example: '₦450,000' },
  { key: 'caution_fee', token: '{{caution_fee}}', label: 'Caution Fee', category: 'Financials', example: '₦350,000' },
  { key: 'legal_fee', token: '{{legal_fee}}', label: 'Legal / Agreement Fee', category: 'Financials', example: '₦175,000' },
  { key: 'other_fees', token: '{{other_fees}}', label: 'Other Fees', category: 'Financials', example: '₦100,000' },
  { key: 'total_package', token: '{{total_package}}', label: 'Total Package', category: 'Financials', example: '₦4,575,000' },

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
  content: `RESIDENTIAL TENANCY AGREEMENT

THIS TENANCY AGREEMENT is made this {{date}}

BETWEEN:
{{landlord_name}} (represented by {{pm_company_name}}, Email: {{pm_email}}, Phone: {{pm_phone}}), hereinafter referred to as the "LANDLORD" (which expression shall where the context so admits include its successors-in-title and assigns) of the ONE PART;

AND:
{{tenant_name}} (Email: {{tenant_email}}, Phone: {{tenant_phone}}), hereinafter referred to as the "TENANT" (which expression shall where the context so admits include his or her heirs, personal representatives, and permitted assigns) of the OTHER PART.

1. PREMISES
The Landlord agrees to let and the Tenant agrees to take the residential apartment known as {{unit_name}} at {{property_name}}, situated at {{property_address}} (the "Premises"), together with the fixtures and fittings therein, for residential use only.

2. TERM AND COMMENCEMENT
This Tenancy shall be for a fixed term of {{tenancy_duration}}, commencing on {{lease_start_date}} and expiring on {{lease_end_date}}. Any renewal shall be by mutual written agreement of the parties prior to expiry.

3. RENT AND TOTAL PACKAGE BREAKDOWN
The Tenant agrees to pay the Total Package sum summarized below in advance before taking possession:
- Base Annual Rent: {{rent_amount}}
- Service Charge: {{service_charge}}
- Refundable Caution Fee: {{caution_fee}}
- Legal / Agreement Fee: {{legal_fee}}
- Other Applicable Fees: {{other_fees}}
- Total Package Payable: {{total_package}}

All payments made through Upward Pay shall be duly receipted and recorded as conclusive evidence of payment. The Caution Fee shall be refunded to the Tenant within thirty (30) days after vacant possession is yielded, less any documented cost of repairing damage beyond fair wear and tear or settling unpaid utility bills.

4. TENANT COVENANTS
The Tenant covenants with the Landlord as follows:
(a) To pay all agreed rent, service charges, and utility bills (including electricity, water, waste disposal, and estate dues) promptly as they fall due.
(b) To use the Premises strictly for lawful residential purposes and not to cause nuisance or annoyance to neighbouring occupants.
(c) To keep the interior of the Premises, fixtures, and fittings in good, tenantable repair (fair wear and tear excepted).
(d) Not to sublet, assign, or part with possession of the Premises or any part thereof without the prior written consent of the Landlord or {{pm_company_name}}.
(e) Not to carry out structural alterations without prior written consent.
(f) To permit the Landlord or authorized representatives of {{pm_company_name}} to inspect the Premises at reasonable times upon giving at least forty-eight (48) hours notice, except in emergencies.

5. LANDLORD AND MANAGER COVENANTS
The Landlord covenants with the Tenant as follows:
(a) That the Tenant, paying the agreed rent and observing the covenants herein, shall peaceably hold and enjoy the Premises without unlawful interruption.
(b) To maintain the external structure, roof, and main structural elements of the building in good repair, provided damage was not caused by the Tenant's negligence.
(c) To keep any common areas managed under the Service Charge clean, safe, and operational.

6. MAINTENANCE, TERMINATION, AND NOTICE
Either party seeking not to renew this Tenancy at expiry shall give written notice in accordance with the applicable Tenancy Law of the State in which the Premises is located. Upon termination or expiry, the Tenant shall yield up vacant possession peacefully in good condition and return all keys and access cards to {{pm_company_name}}.

7. DISPUTE RESOLUTION AND GOVERNING LAW
This Agreement shall be governed by and construed in accordance with the laws of the Federal Republic of Nigeria and the applicable Tenancy Law of the State where the Premises is situated. The parties shall first attempt to resolve any dispute amicably within fourteen (14) days before resorting to mediation or a court of competent jurisdiction.

IN WITNESS WHEREOF the parties have electronically or physically executed this Agreement on the date first written above.

SIGNED FOR AND ON BEHALF OF THE LANDLORD:
Name: {{pm_company_name}}
Email: {{pm_email}}
Date: {{date}}

SIGNED BY THE TENANT:
Name: {{tenant_name}}
Email: {{tenant_email}}
Date: {{date}}`,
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

/**
 * Checks whether a document template's `content` points to an uploaded S3 file key
 * rather than inline mergeable text.
 */
export function isS3DocumentTemplateKey(content?: string | null): boolean {
  const trimmed = String(content || '').trim();
  if (!trimmed) return false;
  if (trimmed.includes('\n')) return false;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return false;
  return (
    trimmed.startsWith('pm-documents/') ||
    trimmed.startsWith('templates/') ||
    trimmed.startsWith('documents/') ||
    trimmed.startsWith('alliance/') ||
    trimmed.startsWith('uploads/') ||
    /\.(pdf|docx|doc)$/i.test(trimmed)
  );
}

function formatMoney(amount: number | null | undefined, currency?: string | null): string {
  const num = Number(amount ?? 0);
  const symbol = !currency || currency.toUpperCase() === 'NGN' ? '₦' : `${currency.toUpperCase()} `;
  if (!Number.isFinite(num) || num <= 0) {
    return `${symbol}0`;
  }
  return `${symbol}${Math.round(num).toLocaleString('en-NG')}`;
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
    service_charge: formatMoney(ctx.serviceCharge ?? 0, ctx.currency),
    caution_fee: formatMoney(ctx.cautionFee ?? 0, ctx.currency),
    legal_fee: formatMoney(ctx.legalFee ?? 0, ctx.currency),
    other_fees: formatMoney(ctx.otherFees ?? 0, ctx.currency),
    total_package:
      ctx.totalPackage != null ? formatMoney(ctx.totalPackage, ctx.currency) : '',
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
