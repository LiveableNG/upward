import { Suspense } from 'react'
import FallbackSuspense from '@/components/FallbackSuspense'
import { ConnectTokenClient } from './ConnectTokenClient'

export function generateStaticParams() {
  return [{ token: 'placeholder' }]
}

export default function ConnectTokenPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading…" />}>
      <ConnectTokenClient />
    </Suspense>
  )
}
