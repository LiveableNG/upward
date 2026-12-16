import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Upward Alliance — Shared Property Listing & Referral Network',
  description:
    'Federated multi-listing, discovery, and client referral marketplace for Upward PM and Good Tenants property managers.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
