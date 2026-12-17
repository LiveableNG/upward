'use client';

import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, Building2, UserCheck } from 'lucide-react';
import { useToast } from '@upward/ui';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';
import { useAllianceProfile, useUpdateAllianceProfile } from '@/features/alliance/hooks/useAlliance';

const profileSchema = z.object({
  pmTitle: z.string().max(120, 'Title must be 120 characters or fewer').optional(),
  bio: z.string().max(1000, 'Bio must be 1000 characters or fewer').optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function AllianceSettingsPage() {
  const toast = useToast();
  const { identitySource, profile: authProfile } = useAllianceAuth();
  const { data: profile, isLoading } = useAllianceProfile();
  const updateMutation = useUpdateAllianceProfile();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      pmTitle: '',
      bio: '',
    },
  });

  useEffect(() => {
    if (profile) {
      reset({
        pmTitle: profile.pmTitle || '',
        bio: profile.bio || '',
      });
    }
  }, [profile, reset]);

  const onSubmit = async (values: ProfileFormValues) => {
    try {
      await updateMutation.mutateAsync({
        pmTitle: values.pmTitle?.trim() || undefined,
        bio: values.bio?.trim() || undefined,
      });
      toast.success('Alliance profile updated');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update profile');
    }
  };

  if (isLoading) {
    return (
      <div className="alliance-page">
        <div className="animate-pulse" style={{ height: 240, borderRadius: 12, background: 'var(--border)' }} />
      </div>
    );
  }

  return (
    <div className="alliance-page" style={{ maxWidth: 720 }}>
      <div className="page-header" style={{ marginBottom: 24 }}>
        <h1 className="page-title">Alliance Profile</h1>
        <p className="page-subtitle">
          Customize how your agency appears to partner property managers and house hunters on Upward Pay.
        </p>
      </div>

      <div className="alliance-card" style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <Building2 size={20} />
          <strong>{authProfile?.companyName || authProfile?.displayName || 'Property Manager'}</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-muted)' }}>
          <UserCheck size={15} />
          <span>
            Connected via {identitySource === 'GOOD_TENANTS' ? 'Good Tenants' : 'Upward PM'}
            {authProfile?.email ? ` • ${authProfile.email}` : ''}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="alliance-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <label htmlFor="pmTitle" style={{ display: 'block', fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
            Headline / Role Title
          </label>
          <input
            id="pmTitle"
            type="text"
            placeholder="e.g., Principal Letting Manager • Victoria Island & Lekki"
            className="form-input"
            {...register('pmTitle')}
          />
          {errors.pmTitle && (
            <p style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>{errors.pmTitle.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="bio" style={{ display: 'block', fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
            Agency Bio
          </label>
          <textarea
            id="bio"
            rows={5}
            placeholder="Share your agency's focus areas, portfolio strengths, and referral collaboration terms..."
            className="form-input"
            {...register('bio')}
          />
          {errors.bio && (
            <p style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>{errors.bio.message}</p>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={!isDirty || updateMutation.isPending}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <Save size={16} />
            <span>{updateMutation.isPending ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
