'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as coResidentService from '../services/coResidentService'
import { useAuth } from '@/features/auth/AuthContext'

export function useUnitCoResidents(propertyUuid: string | null | undefined) {
  return useQuery({
    queryKey: ['co-residents', 'unit', propertyUuid],
    queryFn: () => coResidentService.getUnitCoResidents(propertyUuid as string),
    enabled: Boolean(propertyUuid),
    staleTime: 60 * 1000,
  })
}

export function usePendingCoResidentInvites(enabled = true) {
  return useQuery({
    queryKey: ['co-residents', 'pending-invites'],
    queryFn: () => coResidentService.getPendingCoResidentInvites(),
    enabled,
    staleTime: 30 * 1000,
  })
}

export function usePublicCoResidentInvite(token: string | null | undefined) {
  return useQuery({
    queryKey: ['co-residents', 'public-invite', token],
    queryFn: () => coResidentService.previewPublicCoResidentInvite(token as string),
    enabled: Boolean(token),
    retry: false,
  })
}

export function useInviteCoResident(propertyUuid: string | null | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: coResidentService.InviteCoResidentPayload) =>
      coResidentService.inviteCoResident(propertyUuid as string, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['co-residents', 'unit', propertyUuid] })
    },
  })
}

export function useUpdateCoResidentPermissions(propertyUuid: string | null | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: {
      coResidentUuid: string
      payload: coResidentService.UpdateCoResidentPermissionsPayload
    }) =>
      coResidentService.updateCoResidentPermissions(vars.coResidentUuid, vars.payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['co-residents', 'unit', propertyUuid] })
    },
  })
}

export function useRevokeCoResident(propertyUuid: string | null | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (coResidentUuid: string) =>
      coResidentService.revokeCoResident(coResidentUuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['co-residents', 'unit', propertyUuid] })
    },
  })
}

export function useRespondCoResidentInvite() {
  const queryClient = useQueryClient()
  const { refreshUser } = useAuth()
  return useMutation({
    mutationFn: (vars: { inviteUuid: string; action: 'APPROVE' | 'DECLINE' }) =>
      vars.action === 'APPROVE'
        ? coResidentService.approveCoResidentInvite(vars.inviteUuid)
        : coResidentService.declineCoResidentInvite(vars.inviteUuid),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['co-residents'] }),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['pendingPayments'] }),
        queryClient.invalidateQueries({ queryKey: ['rent-vault'] }),
        refreshUser?.().catch(() => {}),
      ])
    },
  })
}

export function useLeaveUnitAsCoResident() {
  const queryClient = useQueryClient()
  const { refreshUser } = useAuth()
  return useMutation({
    mutationFn: (coResidentUuid: string) =>
      coResidentService.leaveUnitAsCoResident(coResidentUuid),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['co-residents'] }),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['pendingPayments'] }),
        queryClient.invalidateQueries({ queryKey: ['rent-vault'] }),
        refreshUser?.().catch(() => {}),
      ])
    },
  })
}

export function useAcceptCoResidentInviteByToken() {
  const queryClient = useQueryClient()
  const { refreshUser } = useAuth()
  return useMutation({
    mutationFn: (token: string) =>
      coResidentService.acceptCoResidentInviteByToken(token),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['co-residents'] }),
        queryClient.invalidateQueries({ queryKey: ['profile'] }),
        queryClient.invalidateQueries({ queryKey: ['pendingPayments'] }),
        queryClient.invalidateQueries({ queryKey: ['rent-vault'] }),
        refreshUser?.().catch(() => {}),
      ])
    },
  })
}
