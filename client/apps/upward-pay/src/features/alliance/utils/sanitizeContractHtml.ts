const HTML_TAG_REGEX = /<\/?(p|div|h[1-6]|table|thead|tbody|tr|td|th|ul|ol|li|strong|em|b|i|u|br|hr|span|blockquote)\b[^>]*>/i;

export function isHtmlContract(content?: string | null): boolean {
  return HTML_TAG_REGEX.test(String(content || ''));
}

/**
 * Strips potentially dangerous elements and event handlers from HTML contract content
 * before rendering inside the tenant review UI.
 */
export function sanitizeContractHtml(raw: string): string {
  const input = String(raw || '');
  if (!input) return '';

  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button|textarea|select|meta|link)[\s\S]*?>/gi, '')
    .replace(/<\/(iframe|object|embed|form|button|textarea|select)>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, '')
    .replace(/\s+(href|src)\s*=\s*javascript:[^\s>]+/gi, '');
}
