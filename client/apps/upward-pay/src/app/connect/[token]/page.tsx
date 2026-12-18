import { ConnectLinkLandingView } from '@/features/company-connection/components/ConnectLinkLandingView'

export default async function ConnectTokenPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <ConnectLinkLandingView token={token} />
}
