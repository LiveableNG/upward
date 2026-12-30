export function getUpwardPayBaseUrl(): string {
  const raw =
    process.env.UPWARD_PAY_URL ||
    process.env.PAY_APP_URL ||
    process.env.FRONTEND_URL ||
    'https://upward.goodtenants.io';

  return (raw.split(',')[0] ?? 'https://upward.goodtenants.io')
    .trim()
    .replace(/\/+$/, '');
}

export function buildAllianceReferralPath(shareToken: string): string {
  return `/alliance/ref/${shareToken}`;
}

export function buildAllianceReferralUrl(shareToken: string): string {
  return `${getUpwardPayBaseUrl()}${buildAllianceReferralPath(shareToken)}`;
}

export function buildAllianceDealPath(shareToken: string): string {
  return `/alliance/deal/${shareToken}`;
}

export function buildAllianceDealUrl(shareToken: string): string {
  return `${getUpwardPayBaseUrl()}${buildAllianceDealPath(shareToken)}`;
}

export function attachReferralShareUrl<T extends { shareToken: string }>(
  referral: T,
): T & { shareUrl: string } {
  return {
    ...referral,
    shareUrl: buildAllianceReferralUrl(referral.shareToken),
  };
}
