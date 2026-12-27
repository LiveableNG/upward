'use client'

import React, { Suspense } from 'react'
import FallbackSuspense from '@/components/FallbackSuspense'
import { CoResidentsScreen } from '@/features/co-residents/components/CoResidentsScreen'

export default function CoResidentsPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading co-residents…" />}>
      <CoResidentsScreen />
    </Suspense>
  )
}
