import type {
  CoResidentPermissions,
  UnitMembershipRole,
} from '@/features/co-residents/types'

export interface BankDetails {
  accountNumber?: string
  accountName?: string
  bankCode?: string
  bankName?: string
}

export interface UserProfile {
  id: number
  uuid: string
  email: string
  firstName: string
  lastName: string
  role?: string | null
  phone?: string | null
  dateOfBirth?: string
  isIdentityVerified?: boolean
  savingsWalletEnabled?: boolean
  verificationOn?: boolean
  gender?: string
  address?: string
  rentEndDate?: string
  profilePic?: string
  profileSlug?: string | null
  bio?: string | null
  termsAcceptedAt?: string | null
  termsVersion?: string | null
  properties?: Array<{
    id: number;
    uuid?: string;
    address: string;
    rentStartDate?: string;
    rentEndDate: string;
    rentAmount?: number;
    rentType?: string;
    initialAmountPaid?: number;
    pmId?: number;
    managerId?: number;
    pmUnitId?: string;
    paymentProofs?: any[];
    isManaged?: boolean;
    isVerified?: boolean;
    isPmVerified?: boolean;
    isPlatformLinked?: boolean;
    verificationStatus?: string;
    rejectionReason?: string | null;
    blockName?: string;
    residentType?: 'TENANT' | 'LANDLORD';
    membershipRole?: UnitMembershipRole;
    coResidentUuid?: string;
    mainResidentName?: string;
    coResidentAccessPreset?: 'FULL' | 'CUSTOM';
    coResidentPermissions?: CoResidentPermissions;
    canAccessMyHome?: boolean;
    canAccessLoans?: boolean;
    connectionEntryMethod?: string | null;
    platformId?: number;
    company?: any;
    manager?: any;
    pm?: any;
    externalUnitId?: string;
    managerName?: string;
    managerPhone?: string;
    managerEmail?: string;
    companyName?: string;
    companyPhone?: string;
    companyEmail?: string;
    isPastTenancy?: boolean;
    location?: {
      area?: string;
      subarea?: string;
      address?: string;
      state?: string;
      country?: string;
    }
    unitName?: string;
    manualAccount?: {
      accountNumber: string;
      accountName: string;
      bankName: string;
      bankCode?: string;
    }
    pmManualAccount?: {
      accountNumber: string;
      accountName: string;
      bankName: string;
      bankCode?: string;
    };
    amountPaid?: number;
    amountRemaining?: number;
  }>
  isFromWaitlist: boolean
  isFromInvite: boolean
  pendingCoResidentInvitesCount?: number
  createdAt: string
  updatedAt: string
  bankDetails?: BankDetails | null
  kycVerification?: {
    idType?: 'BVN' | 'NIN'
    idNumberMasked?: string
  }
}

export interface AuthResponse {
  accessToken: string
  user: UserProfile
  refreshToken?: string
  isNewUser?: boolean
}
