'use client'

import { useParams } from 'next/navigation'
import { ConnectLinkLandingView } from '@/features/company-connection/components/ConnectLinkLandingView'

export function ConnectTokenClient() {
  const params = useParams<{ token?: string | string[] }>()
  const raw = params?.token
  const token = Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null)
  return <ConnectLinkLandingView token={token} />
}
