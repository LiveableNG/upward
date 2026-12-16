import { Suspense } from 'react';
import FallbackSuspense from '@/components/FallbackSuspense';
import { SharedTenantCollectionClient } from './SharedTenantCollectionClient';

export function generateStaticParams() {
  return [{ token: 'placeholder' }];
}

export default function SharedTenantCollectionPage() {
  return (
    <Suspense fallback={<FallbackSuspense message="Loading shared properties..." />}>
      <SharedTenantCollectionClient />
    </Suspense>
  );
}
