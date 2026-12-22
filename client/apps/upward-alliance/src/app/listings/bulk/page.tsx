'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Legacy /listings/bulk route redirects seamlessly to the unified /listings/new composer.
 */
export default function BulkUploadRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/listings/new');
  }, [router]);

  return null;
}
