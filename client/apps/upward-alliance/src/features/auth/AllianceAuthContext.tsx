'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { request } from '@/lib/api-client';

export type AllianceIdentitySource = 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
export type AllianceVerificationStatus = 'UNVERIFIED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export interface AllianceAuthProfile {
  id: number;
  uuid: string;
  pmId: number;
  pmUuid?: string;
  source?: AllianceIdentitySource;
  externalPmId?: string | null;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  avatarUrl?: string | null;
  verificationStatus?: AllianceVerificationStatus;
  verificationMethod?: string | null;
  niesvNumber?: string | null;
  verificationDocUrl?: string | null;
  signedVerificationDocUrl?: string | null;
  parentProfileId?: number | null;
  subAgentStatus?: 'PENDING' | 'APPROVED' | 'REVOKED' | null;
  subscriptionTier?: 'FREE' | 'TIER_2' | 'TIER_3' | null;
  hasExistingUpwardPmAccount?: boolean;
  needsUpwardPmPassword?: boolean;
  isEnabled: boolean;
  canPublishListings?: boolean;
  workspaceMode?: 'LITE' | 'FULL';
  selectedWorkspaceMode?: 'LITE' | 'FULL' | null;
  workspaceModeSelectedAt?: string | null;
  hasSelectedWorkspaceMode?: boolean;
  pmTitle: string | null;
  bio: string | null;
}

export interface AllianceActorInfo {
  isEmployee: boolean;
  employeeId?: number;
  accessLevel?: 'ALL' | 'CUSTOM' | string;
  employeeName?: string | null;
  employeeEmail?: string | null;
  jobTitle?: string | null;
}

interface AllianceAuthContextValue {
  profile: AllianceAuthProfile | null;
  actor: AllianceActorInfo;
  identitySource: AllianceIdentitySource | null;
  canLinkInventory: boolean;
  canPublishListings: boolean;
  workspaceMode: 'LITE' | 'FULL';
  selectedWorkspaceMode: 'LITE' | 'FULL' | null;
  hasSelectedWorkspaceMode: boolean;
  isPackageModalOpen: boolean;
  openPackageModal: () => void;
  closePackageModal: () => void;
  selectWorkspaceMode: (mode: 'LITE' | 'FULL') => Promise<void>;
  returnUrl: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  refreshAuth: () => Promise<void>;
  setReturnUrl: (url: string | null) => void;
  logout: () => Promise<void>;
}

const AllianceAuthContext = createContext<AllianceAuthContextValue | null>(null);
const RETURN_URL_STORAGE_KEY = 'upward_alliance_return_url';

export function AllianceAuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<AllianceAuthProfile | null>(null);
  const [actor, setActor] = useState<AllianceActorInfo>({ isEmployee: false });
  const [identitySource, setIdentitySource] = useState<AllianceIdentitySource | null>(null);
  const [canLinkInventory, setCanLinkInventory] = useState(false);
  const [returnUrl, setReturnUrlState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [employeeModeOverride, setEmployeeModeOverride] = useState<'LITE' | 'FULL' | null>(null);

  const openPackageModal = useCallback(() => setIsPackageModalOpen(true), []);
  const closePackageModal = useCallback(() => setIsPackageModalOpen(false), []);

  const setReturnUrl = useCallback((url: string | null) => {
    setReturnUrlState(url);
    if (typeof window !== 'undefined') {
      if (url) {
        sessionStorage.setItem(RETURN_URL_STORAGE_KEY, url);
      } else {
        sessionStorage.removeItem(RETURN_URL_STORAGE_KEY);
      }
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await request<{
        data: {
          profile: AllianceAuthProfile;
          identitySource: AllianceIdentitySource;
          canLinkInventory: boolean;
          actor?: AllianceActorInfo;
        };
      }>('/alliance/auth/me');

      setProfile(res.data.profile);
      setActor(res.data.actor ?? { isEmployee: false });
      setIdentitySource(res.data.identitySource);
      setCanLinkInventory(res.data.canLinkInventory);

      if (typeof window !== 'undefined') {
        const fetchedActor = res.data.actor;
        if (fetchedActor?.isEmployee && fetchedActor.employeeId) {
          const empKey = `upward_alliance_emp_mode:${res.data.profile.pmId}:${fetchedActor.employeeId}`;
          const savedEmp = window.localStorage.getItem(empKey);
          setEmployeeModeOverride(savedEmp === 'LITE' || savedEmp === 'FULL' ? savedEmp : null);
        } else {
          setEmployeeModeOverride(null);
        }
      }

      if (typeof window !== 'undefined') {
        const storedReturn = sessionStorage.getItem(RETURN_URL_STORAGE_KEY);
        if (storedReturn) {
          setReturnUrlState(storedReturn);
        } else {
          setReturnUrlState(
            res.data.identitySource === 'GOOD_TENANTS'
              ? process.env.NEXT_PUBLIC_GT_DASHBOARD_URL || 'https://dashboard.goodtenants.io'
              : process.env.NEXT_PUBLIC_UPWARD_PM_URL || 'http://localhost:3002',
          );
        }
      }
    } catch {
      setProfile(null);
      setActor({ isEmployee: false });
      setIdentitySource(null);
      setCanLinkInventory(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    try {
      await request('/alliance/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout transport errors
    }
    setProfile(null);
    setActor({ isEmployee: false });
    setIdentitySource(null);
    setCanLinkInventory(false);
    setEmployeeModeOverride(null);
    setIsPackageModalOpen(false);
    setReturnUrl(null);
    queryClient.clear();
  }, [setReturnUrl, queryClient]);

  const selectWorkspaceMode = useCallback(
    async (mode: 'LITE' | 'FULL') => {
      if (actor?.isEmployee && actor.employeeId && profile?.pmId) {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            `upward_alliance_emp_mode:${profile.pmId}:${actor.employeeId}`,
            mode,
          );
        }
        setEmployeeModeOverride(mode);
        setIsPackageModalOpen(false);
        return;
      }

      const modeRes = await request<{ data?: { reconciledUpwardPm?: boolean } }>(
        '/pm/alliance/profile/workspace-mode',
        {
          method: 'PATCH',
          body: JSON.stringify({ mode }),
        },
      );

      if (mode === 'FULL' && (profile?.hasExistingUpwardPmAccount || modeRes?.data?.reconciledUpwardPm)) {
        await refreshAuth();
        setIsPackageModalOpen(false);
        return;
      }

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              selectedWorkspaceMode: mode,
              workspaceMode: mode,
              hasSelectedWorkspaceMode: true,
              workspaceModeSelectedAt: new Date().toISOString(),
            }
          : prev,
      );
      setIsPackageModalOpen(false);
    },
    [actor?.isEmployee, actor?.employeeId, profile?.pmId, profile?.hasExistingUpwardPmAccount, refreshAuth],
  );

  const canPublishListings = (() => {
    if (!profile) return false;
    if (typeof profile.canPublishListings === 'boolean') return profile.canPublishListings;
    const src = profile.source || identitySource || 'UPWARD_PM';
    const isHost = (src === 'UPWARD_PM' || src === 'GOOD_TENANTS') && profile.isEnabled;
    const isVerified = profile.verificationStatus === 'VERIFIED' && profile.isEnabled;
    const isSubAgent = Boolean(
      profile.parentProfileId && profile.subAgentStatus === 'APPROVED' && profile.isEnabled,
    );
    return isHost || isVerified || isSubAgent;
  })();
  const selectedWorkspaceMode: 'LITE' | 'FULL' | null = actor?.isEmployee
    ? employeeModeOverride
    : profile?.selectedWorkspaceMode === 'LITE' || profile?.selectedWorkspaceMode === 'FULL'
      ? profile.selectedWorkspaceMode
      : null;

  const hasSelectedWorkspaceMode = actor?.isEmployee
    ? Boolean(employeeModeOverride)
    : Boolean(profile?.hasSelectedWorkspaceMode || selectedWorkspaceMode);

  const workspaceMode: 'LITE' | 'FULL' =
    selectedWorkspaceMode ?? profile?.workspaceMode ?? (canPublishListings ? 'FULL' : 'LITE');

  return (
    <AllianceAuthContext.Provider
      value={{
        profile,
        actor,
        identitySource,
        canLinkInventory,
        canPublishListings,
        workspaceMode,
        selectedWorkspaceMode,
        hasSelectedWorkspaceMode,
        isPackageModalOpen,
        openPackageModal,
        closePackageModal,
        selectWorkspaceMode,
        returnUrl,
        isLoading,
        isAuthenticated: Boolean(profile),
        refreshAuth,
        setReturnUrl,
        logout,
      }}
    >
      {children}
    </AllianceAuthContext.Provider>
  );
}

export function useAllianceAuth() {
  const ctx = useContext(AllianceAuthContext);
  if (!ctx) {
    throw new Error('useAllianceAuth must be used within AllianceAuthProvider');
  }
  return ctx;
}
