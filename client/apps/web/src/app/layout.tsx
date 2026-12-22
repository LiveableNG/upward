import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { StructuredData } from '@/components/layout/structured-data'
import { ThemeProvider } from '@/components/ThemeProvider'
import { ToastProvider } from '@/components/common/Toast'
import './globals.css'
import '@/styles/legal.css'

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#141413' },
  ],
  width: 'device-width',
  initialScale: 1,
}

const webUrl = process.env.NEXT_PUBLIC_WEB_URL || 'https://upward.goodtenants.io'

export const metadata: Metadata = {
  metadataBase: new URL(webUrl),
  title: {
    default: 'Upward | Verified Apartments, Rent Savings, Flexible Rent & Groceries',
    template: '%s | Upward',
  },
  description:
    'Find verified apartments, automate rent savings, unlock flexible rent financing, build your Rent Passport, and shop groceries in one Nigerian housing and lifestyle platform.',
  keywords: [
    'rent passport',
    'rental history',
    'home financing',
    'Nigeria',
    'Africa',
    'GoodTenants',
    'upward',
    'property management',
  ],
  authors: [{ name: 'GoodTenants' }],
  creator: 'GoodTenants',
  publisher: 'GoodTenants',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Upward — Build With Your Rent',
    description:
      'Unlock access to structured, low-cost home financing. Build credibility while you rent.',
    url: webUrl,
    siteName: 'Upward',
    images: [
      {
        url: '/branding/favicon.jpg',
        width: 800,
        height: 600,
        alt: 'Upward — Build With Your Rent',
      },
    ],
    locale: 'en_NG',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Upward',
    description: 'Build your Rent Passport. Unlock home financing.',
    images: ['/branding/favicon.jpg'],
    creator: '@goodtenants',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: '/favicon.svg',
  },
  verification: {
    google: 'ISH42y-ed5ACesKfszpIWdQB54X4h2iRJz_xEVSvpiM',
  },
}

const GA_ID = process.env['NEXT_PUBLIC_GA_ID']

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500;1,9..144,600&family=Inter:wght@300;400;500;600;700;800&family=Inter+Tight:wght@600;700;800;900&family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  // Default to light mode (dark mode support is temporarily disabled)
                  document.documentElement.classList.add('theme--light');
                } catch (e) {}
              })();
            `,
          }}
        />
        <StructuredData />
      </head>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <ToastProvider>
            {children}
          </ToastProvider>
        </ThemeProvider>

        {GA_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_ID}', { page_path: window.location.pathname });
              `}
            </Script>
          </>
        )}
      </body>
    </html>
  )
}
