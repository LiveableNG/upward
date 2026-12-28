import { api } from '@/lib/api'
import { request } from '@/lib/api-client'
import type {
  CompanyConnectionRecord,
  CompanyConnectionStatusResponse,
  ConnectableCompany,
  CreateCompanyConnectionPayload,
  ResolvedCompanyConnection,
} from '../types'

interface ApiEnvelope<T> {
  success: boolean
  data: T
}

export async function validateCompanyCode(code: string): Promise<ResolvedCompanyConnection> {
  const res = (await api.post('/user/company-connection/validate-code', {
    code,
  })) as ApiEnvelope<ResolvedCompanyConnection>
  return res.data
}

export async function resolveCompanyLink(token: string): Promise<ResolvedCompanyConnection> {
  const res = (await api.get(
    `/user/company-connection/resolve-link?token=${encodeURIComponent(token)}`,
  )) as ApiEnvelope<ResolvedCompanyConnection>
  return res.data
}

export async function resolvePublicCompanyLink(
  token: string,
): Promise<ResolvedCompanyConnection> {
  const res = (await api.get(
    `/public/company-connection/resolve?token=${encodeURIComponent(token)}`,
  )) as ApiEnvelope<ResolvedCompanyConnection>
  return res.data
}

export async function searchConnectableCompanies(
  query: string,
): Promise<ConnectableCompany[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''
  const res = (await api.get(
    `/user/company-connection/companies${qs}`,
  )) as ApiEnvelope<ConnectableCompany[]>
  return res.data || []
}

export async function createCompanyConnectionRequest(
  payload: CreateCompanyConnectionPayload,
): Promise<CompanyConnectionRecord> {
  const res = (await api.post(
    '/user/company-connection/requests',
    payload,
  )) as ApiEnvelope<CompanyConnectionRecord>
  return res.data
}

export async function getCompanyConnectionStatus(): Promise<CompanyConnectionStatusResponse> {
  const res = (await api.get(
    '/user/company-connection/status',
  )) as ApiEnvelope<CompanyConnectionStatusResponse>
  return res.data ?? { latest: null, connections: [] }
}

export async function resetCompanyConnectionRequest(
  propertyUuid: string,
): Promise<{ deletedPropertyUuid: string; previousStatus: string }> {
  const res = await request<
    ApiEnvelope<{ deletedPropertyUuid: string; previousStatus: string }>
  >(`/user/company-connection/requests/${encodeURIComponent(propertyUuid)}`, {
    method: 'DELETE',
  })
  return res.data
}
