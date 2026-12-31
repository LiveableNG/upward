'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserCheck, ArrowRight } from 'lucide-react';
import { UpwardLogo, useToast } from '@upward/ui';
import { request } from '@/lib/api-client';
import { useAllianceAuth } from '@/features/auth/AllianceAuthContext';

const completeProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(150),
  phone: z.string().trim().min(7, 'Please enter a valid phone number').max(40),
});

type CompleteProfileFormValues = z.infer<typeof completeProfileSchema>;

export function CompleteProfileGateModal() {
  const toast = useToast();
  const { profile, identitySource, isAuthenticated, isLoading, refreshAuth } = useAllianceAuth();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CompleteProfileFormValues>({
    resolver: zodResolver(completeProfileSchema),
    defaultValues: {
      fullName: profile?.displayName || '',
      phone: profile?.phone || '',
    },
  });

  const needsProfileCompletion =
    !isLoading &&
    isAuthenticated &&
    identitySource === 'ALLIANCE_DIRECT' &&
    (!profile?.displayName?.trim() || !profile?.phone?.trim());

  if (!needsProfileCompletion) {
    return null;
  }

  const onSubmit = async (values: CompleteProfileFormValues) => {
    try {
      await request('/alliance/auth/complete-profile', {
        method: 'POST',
        body: JSON.stringify({
          fullName: values.fullName.trim(),
          phone: values.phone.trim(),
        }),
      });
      await refreshAuth();
      toast.success('Profile details saved!');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to save your details. Please try again.');
    }
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-profile-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000005,
        background: 'rgba(10, 10, 15, 0.55)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        overscrollBehavior: 'contain',
      }}
    >
      <div
        className="alliance-shell__unauth-card"
        style={{ textAlign: 'left', maxWidth: 440, margin: 0 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <UpwardLogo size={28} color="var(--forest)" />
          <span className="alliance-shell__badge">Alliance</span>
        </div>

        <h1 id="complete-profile-title" style={{ textAlign: 'center', marginBottom: 6 }}>
          Complete Your Profile
        </h1>
        <p style={{ textAlign: 'center', marginBottom: 20 }}>
          Before you continue, add your full name and phone number so partner agents and clients
          know who they are working with.
        </p>

        {profile?.email && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              background: 'var(--ivory)',
              border: '1px solid var(--border)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <UserCheck size={15} color="var(--forest)" />
            <span>
              Signed in as <strong>{profile.email}</strong>
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Full Name *
            </label>
            <input
              type="text"
              autoFocus
              placeholder="e.g., John Doe"
              className="form-input"
              {...register('fullName')}
            />
            {errors.fullName && (
              <p style={{ color: 'var(--error)', fontSize: 12, marginTop: 4 }}>
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Phone Number *
            </label>
            <input
              type="tel"
              placeholder="+234 801 234 5678"
              className="form-input"
              {...register('phone')}
            />
            {errors.phone && (
              <p style={{ color: 'var(--error)', fontSize: 12, marginTop: 4 }}>
                {errors.phone.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn--primary"
            disabled={isSubmitting}
            style={{ width: '100%', marginTop: 6 }}
          >
            <span>{isSubmitting ? 'Saving...' : 'Save & Continue'}</span>
            <ArrowRight size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}
