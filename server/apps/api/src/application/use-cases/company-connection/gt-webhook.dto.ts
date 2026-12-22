import { IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator'

export class GtWebhookEnvelopeDto {
  @IsString()
  @IsNotEmpty()
  event!: string

  @IsOptional()
  @IsString()
  event_id?: string

  @IsObject()
  data!: Record<string, any>
}

export interface GtCompanyPropertyPayload {
  id: number | string
  label: string
  address?: string | null
}

export interface GtCompanyCollectRentEnabledData {
  id: number | string
  name: string
  email?: string | null
  phone?: string | null
  address?: string | null
  whitelabel_code?: string | null
  upward_settings?: {
    enable_collect_rent?: boolean
  } | null
  properties?: GtCompanyPropertyPayload[] | null
}

export interface GtUnitApprovedData {
  company_id?: number | string
  goodtenant_company_id?: number | string
  registration_id?: number | string
  property_uuid?: string
  upward_user_id?: string
  status?: string
  resident_type?: string
  is_landlord?: boolean
  goodtenant_unit_id?: number | string
  external_unit_id?: number | string
  unit_id?: number | string
  external_property_id?: number | string
  property_id?: number | string
  rent_amount?: number | string
  rent_start_date?: string
  rent_end_date?: string
  rent_type?: string
  lease_years?: number | string
  settlement_account?: {
    account_number?: string
    bank_code?: string
    account_name?: string
    bank_name?: string
  }
  rent_history?: Array<Record<string, any>>
}

export interface GtUnitRejectedData {
  company_id?: number | string
  goodtenant_company_id?: number | string
  registration_id?: number | string
  property_uuid?: string
  upward_user_id?: string
  status?: string
  resident_type?: string
  is_landlord?: boolean
  goodtenant_unit_id?: number | string
  reason?: string
  rejection_reason?: string
}
