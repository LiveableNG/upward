export type CompanyConnectionEntryMethod = 'CODE' | 'LINK' | 'SEARCH'

export type CompanyConnectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export type ResidentType = 'TENANT' | 'LANDLORD'

export interface ConnectableManager {
  uuid: string
  name: string
  email: string | null
}

export interface ConnectableCompanyProperty {
  uuid: string
  externalPropertyId: string
  label: string
  address: string | null
}

export interface ConnectableCompany {
  uuid: string
  name: string
  address: string | null
  logoUrl: string | null
  manager?: ConnectableManager | null
  properties?: ConnectableCompanyProperty[]
}

export interface ResolvedCompanyConnection {
  connectCodeUuid: string
  code: string
  company: ConnectableCompany
}

export interface CompanyConnectionRecord {
  propertyUuid: string
  status: CompanyConnectionStatus
  company: ConnectableCompany
  blockName: string | null
  unitName: string | null
  residentType?: ResidentType
  entryMethod: CompanyConnectionEntryMethod | null
  rentAmount: number
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

export interface CompanyConnectionStatusResponse {
  latest: CompanyConnectionRecord | null
  connections: CompanyConnectionRecord[]
}

export interface CreateCompanyConnectionPayload {
  companyUuid: string
  companyPropertyUuid?: string
  blockName: string
  unitName: string
  residentType?: ResidentType
  entryMethod: CompanyConnectionEntryMethod
  connectCodeUuid?: string
  rentAmount?: number
}
