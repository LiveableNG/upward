import { Suspense } from 'react';
import FallbackSuspense from '@/components/FallbackSuspense';
import { GuestAllianceDealClient } from './GuestAllianceDealClient';

export function generateStaticParams() {
  return [{ token: 'placeholder' }];
}

export default function GuestAllianceDealPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Opening your Deal Room..." />}>
      <GuestAllianceDealClient />
    </Suspense>
  );
}
