import type { NextConfig } from 'next';

const isStandalone = process.env['NEXT_STANDALONE'] === 'true';

const nextConfig: NextConfig = {
  transpilePackages: ['@upward/ui', '@upward/client-shared', '@upward/document-editor'],
  ...(isStandalone ? { output: 'standalone' as const } : {}),
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').trim();
    if (!apiUrl.startsWith('http')) {
      return [];
    }
    return [
      {
        source: '/api/v1/:path*',
        destination: `${apiUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
