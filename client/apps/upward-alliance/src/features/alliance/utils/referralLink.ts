export function getUpwardPayBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_UPWARD_PAY_URL || 'https://upward.goodtenants.io').replace(
    /\/+$/,
    '',
  )
}

export function buildQuickReferralUrl(
  listingUuid: string,
  agentProfileUuid?: string | null,
): string {
  const base = getUpwardPayBaseUrl()
  if (!agentProfileUuid) {
    return `${base}/alliance/${listingUuid}`
  }
  return `${base}/alliance/${listingUuid}?ref=agt_${encodeURIComponent(agentProfileUuid)}`
}

export function buildWhatsAppShareUrl(params: {
  title: string
  priceLabel?: string
  location?: string
  url: string
}): string {
  const lines = [`Check out this apartment: ${params.title}`]
  if (params.priceLabel) lines.push(`Price: ${params.priceLabel}`)
  if (params.location) lines.push(`Location: ${params.location}`)
  lines.push(`View details and express interest: ${params.url}`)
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
}

export async function copyReferralUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return false
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
      return true
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = url
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
