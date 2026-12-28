'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthContext'
import * as service from '../services/companyConnectionService'
import type { CreateCompanyConnectionPayload } from '../types'

export const COMPANY_CONNECTION_QUERY_KEYS = {
  status: ['company-connection-status'] as const,
  companies: (query: string) => ['company-connection-companies', query] as const,
  resolveLink: (token: string) => ['company-connection-resolve-link', token] as const,
  resolvePublicLink: (token: string) =>
    ['company-connection-resolve-public-link', token] as const,
}

export function useCompanyConnectionStatus(enabled = true) {
  const { isLoggedIn } = useAuth()
  return useQuery({
    queryKey: COMPANY_CONNECTION_QUERY_KEYS.status,
    queryFn: service.getCompanyConnectionStatus,
    enabled: enabled && isLoggedIn,
    staleTime: 30_000,
  })
}

export function useSearchConnectableCompanies(query: string, enabled = true) {
  return useQuery({
    queryKey: COMPANY_CONNECTION_QUERY_KEYS.companies(query),
    queryFn: () => service.searchConnectableCompanies(query),
    enabled,
    staleTime: 60_000,
  })
}

export function useResolveCompanyLink(token: string | null) {
  return useQuery({
    queryKey: COMPANY_CONNECTION_QUERY_KEYS.resolveLink(token || ''),
    queryFn: () => service.resolveCompanyLink(token as string),
    enabled: Boolean(token && token.trim().length > 0),
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export function useResolvePublicCompanyLink(token: string | null) {
  return useQuery({
    queryKey: COMPANY_CONNECTION_QUERY_KEYS.resolvePublicLink(token || ''),
    queryFn: () => service.resolvePublicCompanyLink(token as string),
    enabled: Boolean(token && token.trim().length > 0),
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export function useValidateCompanyCode() {
  return useMutation({
    mutationFn: (code: string) => service.validateCompanyCode(code),
  })
}

export function useCreateCompanyConnectionRequest() {
  const queryClient = useQueryClient()
  const { refreshUser } = useAuth()

  return useMutation({
    mutationFn: (payload: CreateCompanyConnectionPayload) =>
      service.createCompanyConnectionRequest(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: COMPANY_CONNECTION_QUERY_KEYS.status,
        }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
        queryClient.invalidateQueries({ queryKey: ['my-home'] }),
      ])
      await refreshUser?.()
    },
  })
}

export function useResetCompanyConnectionRequest() {
  const queryClient = useQueryClient()
  const { refreshUser } = useAuth()

  return useMutation({
    mutationFn: (propertyUuid: string) =>
      service.resetCompanyConnectionRequest(propertyUuid),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: COMPANY_CONNECTION_QUERY_KEYS.status,
        }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
        queryClient.invalidateQueries({ queryKey: ['my-home'] }),
      ])
      await refreshUser?.()
    },
  })
}
