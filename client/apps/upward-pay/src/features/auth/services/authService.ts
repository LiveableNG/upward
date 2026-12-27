import { request } from '@/lib/api-client'
import { getSignupVoucherCode, clearSignupVoucherCode } from '@/lib/voucher-code'
import {
  readPendingCoResidentToken,
  clearPendingCoResidentToken,
} from '@/features/co-residents/utils/coResidentContext'
import { type AuthResponse, type UserProfile } from '../types'

export async function signup(data: {
  email: string
  password: string
  firstName: string
  lastName: string
  dateOfBirth?: string
  phone?: string
  address?: string
  isFromWaitlist?: boolean
  isFromInvite?: boolean
  hearAboutUs?: string
  voucherCode?: string
  coResidentInviteToken?: string
  properties?: Array<{
    uuid?: string
    address: string
    subarea?: string
    state?: string
    country?: string
    rentDueDate?: string
    companyName?: string
    managerName?: string
  }>
}) {
  const voucherCode = data.voucherCode || getSignupVoucherCode() || undefined
  const coResidentInviteToken =
    data.coResidentInviteToken || readPendingCoResidentToken() || undefined
  const res = await request<AuthResponse>('/user/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      ...data,
      ...(voucherCode ? { voucherCode } : {}),
      ...(coResidentInviteToken ? { coResidentInviteToken } : {}),
    }),
  })
  if (voucherCode) clearSignupVoucherCode()
  if (coResidentInviteToken) clearPendingCoResidentToken()
  return res
}

export async function socialSignIn(data: {
  provider: 'google' | 'apple'
  idToken: string
  firstName?: string
  lastName?: string
  voucherCode?: string
  coResidentInviteToken?: string
}) {
  const voucherCode = data.voucherCode || getSignupVoucherCode() || undefined
  const coResidentInviteToken =
    data.coResidentInviteToken || readPendingCoResidentToken() || undefined
  const res = await request<AuthResponse>('/user/auth/social', {
    method: 'POST',
    body: JSON.stringify({
      ...data,
      ...(voucherCode ? { voucherCode } : {}),
      ...(coResidentInviteToken ? { coResidentInviteToken } : {}),
    }),
  })
  if (voucherCode) clearSignupVoucherCode()
  if (coResidentInviteToken) clearPendingCoResidentToken()
  return res
}

export async function login(credentials: {
  email: string
  password: string
  type?: 'email' | 'phone'
}) {
  return request<AuthResponse>('/user/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export async function logout() {
  return request<{ message: string }>('/user/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export async function requestDeleteAccountOtp() {
  return request<{ success: boolean; emailMasked: string; cooldownSeconds: number }>(
    '/user/auth/delete-account/request-otp',
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export async function deleteAccount(data: { reason?: string; otp: string }) {
  return request<{ success: boolean; message: string }>('/user/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function refreshToken() {
  return request<AuthResponse>('/user/auth/refresh', { method: 'POST', body: JSON.stringify({}) })
}

export async function getMe() {
  return request<UserProfile>('/user/auth/me')
}

export async function updateProfile(data: Partial<UserProfile>) {
  return request<{ success: boolean; user: UserProfile }>('/user/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function acceptTerms(version: string = '2026-08-24') {
  return request<{ success: boolean; termsAcceptedAt: string; termsVersion: string }>(
    '/user/auth/accept-terms',
    {
      method: 'POST',
      body: JSON.stringify({ version }),
    },
  )
}

export async function getAvatarUploadUrl(contentType: string, filename: string) {
  return request<{ key: string; uploadUrl: string; publicUrl: string }>(
    '/user/auth/avatar-upload-url',
    {
      method: 'POST',
      body: JSON.stringify({ contentType, filename }),
    },
  )
}

export async function completeProfile(data: {
  email: string
  password?: string
  fullName: string
  phone?: string
  dateOfBirth?: string
  gender?: string
  invitedByCompanyId?: string
  invitedByCompanyName?: string
  invitedByCompanyLogo?: string
  address?: string
  profilePic?: string
  voucherCode?: string
  properties?: Array<{
    uuid?: string
    address: string
    subarea?: string
    state?: string
    country?: string
    rentDueDate?: string
    companyName?: string
    managerName?: string
  }>
}) {
  const voucherCode = data.voucherCode || getSignupVoucherCode() || undefined
  const res = await request<AuthResponse>('/user/auth/complete-profile', {
    method: 'POST',
    body: JSON.stringify({ ...data, ...(voucherCode ? { voucherCode } : {}) }),
  })
  if (voucherCode) clearSignupVoucherCode()
  return res
}
export async function forgotPassword(email: string) {
  return request<{ success: boolean; message: string }>('/user/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function resetPassword(data: { email: string; otp: string; new: string }) {
  return request<{ success: boolean; message: string }>('/user/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function verifyResetOtp(email: string, otp: string) {
  return request<{ success: boolean; message: string }>('/user/auth/verify-reset-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  })
}

export async function checkEmail(email: string, type?: 'email' | 'phone') {
  return request<{
    exists: boolean
    hasPassword?: boolean
    isInvited?: boolean
    uuid?: string
    isWaitlist?: boolean
    authProvider?: string
  }>('/user/auth/check-email', {
    method: 'POST',
    body: JSON.stringify({ email, type }),
  })
}

export async function requestOTP(
  email: string,
  context: 'SIGNUP' | 'LOGIN' | 'INVITE' | 'PAYMENT' | 'WAITLIST',
  type?: 'email' | 'phone',
  channel?: 'SMS' | 'WHATSAPP',
) {
  return request<{ success: boolean; message: string }>('/user/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ email, context, type, channel }),
  })
}

export async function verifyOTP(
  email: string,
  otp: string,
  context: string,
  type?: 'email' | 'phone',
) {
  return request<{ success: boolean; message?: string; inviteToken?: string }>(
    '/user/auth/verify-otp',
    {
      method: 'POST',
      body: JSON.stringify({ email, otp, context, type }),
    },
  )
}

export async function loginWithOTP(email: string, otp: string, type?: 'email' | 'phone') {
  return request<AuthResponse>('/user/auth/otp-login', {
    method: 'POST',
    body: JSON.stringify({ email, otp, type }),
  })
}

export async function verifyBvn(bvn: string) {
  return verifyKyc({ type: 'BVN', idNumber: bvn })
}

export async function verifyKyc(data: { type: 'BVN' | 'NIN'; idNumber: string }) {
  return request<{ success: boolean; message: string }>('/user/auth/verify-kyc', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}
