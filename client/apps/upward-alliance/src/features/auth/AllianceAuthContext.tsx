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
  isEnabled: boolean;
  canPublishListings?: boolean;
  workspaceMode?: 'LITE' | 'FULL';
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
    setReturnUrl(null);
    queryClient.clear();
  }, [setReturnUrl, queryClient]);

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
  const workspaceMode: 'LITE' | 'FULL' =
    profile?.workspaceMode || (canPublishListings ? 'FULL' : 'LITE');

  return (
    <AllianceAuthContext.Provider
      value={{
        profile,
        actor,
        identitySource,
        canLinkInventory,
        canPublishListings,
        workspaceMode,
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
