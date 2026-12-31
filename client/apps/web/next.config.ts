import type { NextConfig } from 'next'

const isStandalone = process.env['NEXT_STANDALONE'] === 'true'
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://upward-api.vercel.app/api/v1'

const nextConfig: NextConfig = {
  transpilePackages: ['@upward/shared-types', '@upward/client-shared'],
  ...(isStandalone ? { output: 'standalone' as const } : {}),
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${API_URL}/:path*`,
      },
    ]
  },
}

export default nextConfig
