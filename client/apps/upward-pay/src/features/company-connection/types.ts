export type CompanyConnectionEntryMethod = 'CODE' | 'LINK' | 'SEARCH'

export type CompanyConnectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FAILED'

export type ResidentType = 'TENANT' | 'LANDLORD'

export type CompanyUnitInputMode = 'FREE_TEXT' | 'BLOCK_DROPDOWN_AND_FLAT'

export type CompanyUnitFlatInputType = 'ALPHANUMERIC' | 'NUMERIC'

export interface CompanyUnitInputConfig {
  mode: CompanyUnitInputMode
  blockLabel?: string
  blockOptions?: string[]
  blockPrefix?: string
  blockStart?: number
  blockCount?: number
  flatLabel?: string
  flatPrefix?: string
  flatPlaceholder?: string
  flatInputType?: CompanyUnitFlatInputType
}

export interface CompanyOnboardingConfig {
  unitInput?: CompanyUnitInputConfig
}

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
  onboardingConfig?: CompanyOnboardingConfig | null
}

export interface ResolvedCompanyConnection {
  connectCodeUuid: string
  code: string
  company: ConnectableCompany
}

export interface CompanyConnectionRecord {
  propertyUuid: string
  companyPropertyUuid?: string | null
  status: CompanyConnectionStatus
  company: ConnectableCompany
  blockName: string | null
  unitName: string | null
  residentType?: ResidentType
  entryMethod: CompanyConnectionEntryMethod | null
  rentAmount: number
  rejectionReason: string | null
  failureReason?: string | null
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
  unitBlock?: string
  unitFlat?: string
  residentType?: ResidentType
  entryMethod: CompanyConnectionEntryMethod
  connectCodeUuid?: string
  rentAmount?: number
}
