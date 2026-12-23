export type CompanyUnitInputMode = 'FREE_TEXT' | 'BLOCK_DROPDOWN_AND_FLAT'
export type CompanyUnitFlatInputType = 'ALPHANUMERIC' | 'NUMERIC'

export interface CompanyUnitInputConfigDto {
  mode: CompanyUnitInputMode
  blockLabel?: string
  blockOptions?: string[]
  blockPrefix?: string
  blockStart?: number
  blockCount?: number
  flatLabel?: string
  flatPrefix?: string
  flatPlaceholder?: string
  flatInputType?: CompanyUnitFlatInputType
}

export interface CompanyOnboardingConfigDto {
  unitInput?: CompanyUnitInputConfigDto
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function cleanOptionalString(value: unknown, maxLen = 60): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, maxLen)
}

export function normalizeCompanyOnboardingConfig(
  raw: unknown,
): CompanyOnboardingConfigDto | null {
  if (!raw) return null

  let obj: unknown = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      return null
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return null
  }

  const unitInputRaw = (obj as Record<string, unknown>).unitInput
  if (!unitInputRaw || typeof unitInputRaw !== 'object' || Array.isArray(unitInputRaw)) {
    return null
  }

  const ui = unitInputRaw as Record<string, unknown>
  const modeRaw = ui.mode

  if (modeRaw === 'FREE_TEXT') {
    return {
      unitInput: { mode: 'FREE_TEXT' },
    }
  }

  if (modeRaw !== 'BLOCK_DROPDOWN_AND_FLAT') {
    return null
  }

  const blockOptions = Array.isArray(ui.blockOptions)
    ? ui.blockOptions
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 500)
    : undefined

  const blockCountRaw =
    typeof ui.blockCount === 'number' && Number.isFinite(ui.blockCount)
      ? Math.floor(ui.blockCount)
      : undefined
  const blockCount =
    blockCountRaw !== undefined ? Math.min(500, Math.max(1, blockCountRaw)) : undefined

  const blockStartRaw =
    typeof ui.blockStart === 'number' && Number.isFinite(ui.blockStart)
      ? Math.floor(ui.blockStart)
      : undefined
  const blockStart = blockStartRaw !== undefined ? Math.max(0, blockStartRaw) : 1

  const blockPrefix = cleanOptionalString(ui.blockPrefix, 40) || 'Block'
  const blockLabel = cleanOptionalString(ui.blockLabel, 40) || 'Block'
  const flatLabel = cleanOptionalString(ui.flatLabel, 40) || 'Flat'
  const flatPrefix = cleanOptionalString(ui.flatPrefix, 40) || 'Flat'
  const flatPlaceholder = cleanOptionalString(ui.flatPlaceholder, 60)
  const flatInputType: CompanyUnitFlatInputType | undefined =
    ui.flatInputType === 'NUMERIC' ? 'NUMERIC' : undefined

  const normalized: CompanyUnitInputConfigDto = {
    mode: 'BLOCK_DROPDOWN_AND_FLAT',
    blockLabel,
    blockPrefix,
    blockStart,
    ...(blockCount !== undefined ? { blockCount } : {}),
    ...(blockOptions && blockOptions.length > 0 ? { blockOptions } : {}),
    flatLabel,
    flatPrefix,
    ...(flatPlaceholder ? { flatPlaceholder } : {}),
    ...(flatInputType ? { flatInputType } : {}),
  }

  if ((!normalized.blockOptions || normalized.blockOptions.length === 0) && !normalized.blockCount) {
    return null
  }

  return { unitInput: normalized }
}

export function formatStructuredUnitName(
  block: string,
  flat: string,
  flatPrefix = 'Flat',
): string {
  const cleanBlock = block.trim().replace(/\s+/g, ' ')
  const cleanFlat = flat.trim().replace(/\s+/g, ' ')
  const cleanPrefix = flatPrefix.trim() || 'Flat'

  if (!cleanBlock) return cleanFlat
  if (!cleanFlat) return cleanBlock

  const prefixRegex = new RegExp(`^${escapeRegExp(cleanPrefix)}\\b[\\s\\-]*`, 'i')
  let normalizedFlat: string
  if (prefixRegex.test(cleanFlat)) {
    const rest = cleanFlat.replace(prefixRegex, '').trim()
    normalizedFlat = rest ? `${cleanPrefix} ${rest}` : cleanPrefix
  } else {
    normalizedFlat = `${cleanPrefix} ${cleanFlat}`
  }

  return `${cleanBlock} ${normalizedFlat}`
}

export function isNumericFlatValue(flat: string, flatPrefix = 'Flat'): boolean {
  const cleanFlat = flat.trim().replace(/\s+/g, ' ')
  const cleanPrefix = flatPrefix.trim() || 'Flat'
  const prefixRegex = new RegExp(`^${escapeRegExp(cleanPrefix)}\\b[\\s\\-]*`, 'i')
  const rest = prefixRegex.test(cleanFlat)
    ? cleanFlat.replace(prefixRegex, '').trim()
    : cleanFlat
  return /^\d+$/.test(rest)
}
