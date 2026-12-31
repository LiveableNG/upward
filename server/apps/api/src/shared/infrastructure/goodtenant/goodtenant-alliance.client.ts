import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GtAllianceLocation {
  country?: string | null;
  state?: string | null;
  area?: string | null;
  sub_area?: string | null;
}

export interface GtAllianceManager {
  id: number | string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface GtAllianceVacantUnit {
  id: number | string;
  name: string;
  label?: string | null;
  rent_amount?: number | string | null;
  rent_currency?: string | null;
  rent_type?: string | null;
  lease_duration?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  description?: string | null;
  images?: string[] | null;
  manager?: GtAllianceManager | null;
}

export interface GtAllianceProperty {
  id: number | string;
  label: string;
  address?: string | null;
  purpose?: string | null;
  serviced?: boolean | null;
  location?: GtAllianceLocation | null;
  total_units?: number | null;
  vacant_units_count?: number | null;
  vacant_units?: GtAllianceVacantUnit[] | null;
}

export interface GtAllianceBankAccount {
  id: number | string;
  bank_name: string;
  bank_code?: string | null;
  account_name: string;
  account_number: string;
  is_default?: boolean | null;
}

export interface GtAllianceCompanyPropertiesData {
  company?: {
    id: number | string;
    name: string;
    email?: string | null;
    phone?: string | null;
    logo_url?: string | null;
  } | null;
  properties: GtAllianceProperty[];
  bank_accounts?: GtAllianceBankAccount[];
  meta?: {
    current_page?: number;
    per_page?: number;
    total?: number;
    last_page?: number;
  };
}

export interface GtAllianceOnboardTenantPayload {
  company_id: number;
  property_id: number;
  unit_id: number | null;
  unit_name: string;
  alliance_deal_uuid: string;
  upward_user_id: string;
  upward_property_uuid: string;
  tenant: {
    first_name: string;
    last_name: string;
    email: string | null;
    phone: string | null;
    is_corporate: boolean;
    corporate_name: string | null;
  };
  tenancy: {
    rent_amount: number;
    rent_currency: string;
    rent_type: 'yearly' | 'monthly' | 'lease';
    lease_duration: number;
    rent_start_date: string;
    rent_end_date: string;
  };
  payment: {
    amount_paid: number;
    rent_component_paid: number;
    payment_date: string;
    payment_reference: string;
    provider: string;
    breakdown: Array<{ label: string; amount: number }>;
  };
  contract: {
    document_title: string;
    signed_pdf_url: string;
    signed_at: string;
  } | null;
}

export interface GtAllianceOnboardTenantResponseData {
  already_onboarded?: boolean;
  company_id?: number | string;
  property_id?: number | string;
  unit_id?: number | string;
  tenant_id?: number | string;
  upward_property_unit_id?: number | string;
  tenant_app_ready?: boolean;
}

/**
 * Resolves a numeric Good Tenants company ID from explicit externalCompanyId or numeric externalPmId.
 */
export function resolveGtCompanyId(
  externalCompanyId?: string | null,
  externalPmId?: string | null,
): string | null {
  const explicit = externalCompanyId ? String(externalCompanyId).trim() : '';
  if (explicit && /^\d+$/.test(explicit)) {
    return explicit;
  }
  const fallback = externalPmId ? String(externalPmId).trim() : '';
  if (fallback && /^\d+$/.test(fallback)) {
    return fallback;
  }
  return null;
}

/**
 * Outbound HTTP client for Good Tenants' Upward Alliance integration endpoints:
 *   GET  /api-upward/v1/integration/alliance/companies/{company_id}/properties
 *   POST /api-upward/v1/integration/alliance/onboard-tenant
 *
 * Auth: Bearer GOODTENANT_API_TOKEN (matches GT UPWARD_API_TOKEN).
 */
@Injectable()
export class GoodTenantAllianceClient {
  private readonly logger = new Logger(GoodTenantAllianceClient.name);
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(@Optional() private readonly configService?: ConfigService) {
    this.baseUrl = (
      this.configService?.get<string>('GOODTENANT_API_BASE_URL') ||
      process.env.GOODTENANT_API_BASE_URL ||
      'http://liveable-landlord-api.test/api-upward/v1'
    ).replace(/\/$/, '');
    this.token =
      this.configService?.get<string>('GOODTENANT_API_TOKEN') ||
      process.env.GOODTENANT_API_TOKEN ||
      'upward-api-token';
  }

  getOnboardTenantUrl(): string {
    return `${this.baseUrl}/integration/alliance/onboard-tenant`;
  }

  async listCompanyProperties(
    companyId: string | number,
    opts?: {
      include?: Array<'vacant_units' | 'bank_accounts'>;
      search?: string;
      page?: number;
      perPage?: number;
    },
  ): Promise<GtAllianceCompanyPropertiesData> {
    const params = new URLSearchParams();
    if (opts?.include?.length) {
      params.set('include', opts.include.join(','));
    }
    if (opts?.search?.trim()) {
      params.set('search', opts.search.trim());
    }
    if (opts?.page) {
      params.set('page', String(opts.page));
    }
    if (opts?.perPage) {
      params.set('per_page', String(opts.perPage));
    }

    const qs = params.toString();
    const url = `${this.baseUrl}/integration/alliance/companies/${encodeURIComponent(
      String(companyId).trim(),
    )}/properties${qs ? `?${qs}` : ''}`;

    this.logger.debug(`GET ${url}`);

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      signal: AbortSignal.timeout(8_000),
    });

    const parsed = (await this.parseResponse(res, 'GET companies/properties')) as any;
    const data = parsed?.data ?? parsed;
    return {
      company: data?.company ?? null,
      properties: Array.isArray(data?.properties) ? data.properties : [],
      bank_accounts: Array.isArray(data?.bank_accounts) ? data.bank_accounts : [],
      meta: data?.meta,
    };
  }

  async onboardTenant(
    payload: GtAllianceOnboardTenantPayload,
    idempotencyKey: string,
  ): Promise<GtAllianceOnboardTenantResponseData> {
    const url = this.getOnboardTenantUrl();
    this.logger.debug(`POST ${url}`);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const parsed = (await this.parseResponse(res, 'POST onboard-tenant')) as any;
    return (parsed?.data ?? parsed ?? {}) as GtAllianceOnboardTenantResponseData;
  }

  private async parseResponse(res: Response, label: string): Promise<unknown> {
    const text = await res.text();
    let parsed: unknown = {};
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text };
      }
    }

    if (!res.ok) {
      this.logger.warn(`GT alliance ${label} -> ${res.status}`);
      throw new HttpException(
        (typeof parsed === 'object' && parsed !== null
          ? parsed
          : { message: String(parsed) }) as Record<string, unknown>,
        res.status,
      );
    }

    return parsed;
  }
}
