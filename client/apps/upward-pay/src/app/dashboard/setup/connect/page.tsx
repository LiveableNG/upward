'use client'

import { Suspense } from 'react'
import { CompanyConnectionFlow } from '@/features/company-connection/components/CompanyConnectionFlow'
import FallbackSuspense from '@/components/FallbackSuspense'

export default function SetupConnectPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading…" />}>
      <CompanyConnectionFlow />
    </Suspense>
  )
}
