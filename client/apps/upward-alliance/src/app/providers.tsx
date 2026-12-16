'use client';

import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@upward/ui';
import { AllianceAuthProvider } from '@/features/auth/AllianceAuthContext';
import { AllianceShell } from '@/components/layout/AllianceShell';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AllianceAuthProvider>
          <AllianceShell>{children}</AllianceShell>
        </AllianceAuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
