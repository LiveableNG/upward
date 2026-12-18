'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { ConnectLinkLandingView } from '@/features/company-connection/components/ConnectLinkLandingView'
import FallbackSuspense from '@/components/FallbackSuspense'

function ConnectQueryPageInner() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token') || searchParams.get('code')
  return <ConnectLinkLandingView token={token} />
}

export default function ConnectQueryPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading…" />}>
      <ConnectQueryPageInner />
    </Suspense>
  )
}
