'use client'

import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Building2, ChevronDown, MapPin } from 'lucide-react'
import type {
  CompanyUnitInputConfig,
  ConnectableCompany,
  ResidentType,
} from '../types'

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getBlockOptions(cfg?: CompanyUnitInputConfig | null): string[] {
  if (!cfg || cfg.mode !== 'BLOCK_DROPDOWN_AND_FLAT') return []
  if (cfg.blockOptions && cfg.blockOptions.length > 0) {
    return cfg.blockOptions
  }
  const count = cfg.blockCount ?? 0
  if (count < 1) return []
  const prefix = cfg.blockPrefix?.trim() || 'Block'
  const start = cfg.blockStart ?? 1
  return Array.from(
    { length: Math.min(500, count) },
    (_, i) => `${prefix} ${start + i}`,
  )
}

function formatStructuredUnitName(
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

function buildUnitDetailsSchema(
  hasPropertyChoices: boolean,
  useStructuredUnit: boolean,
  blockLabel: string,
  flatLabel: string,
  isNumericFlat: boolean,
) {
  return z
    .object({
      companyPropertyUuid: z.string(),
      blockName: z.string().transform((v) => v.trim()),
      unitName: z.string().transform((v) => v.trim()),
      unitBlock: z.string().transform((v) => v.trim()),
      unitFlat: z.string().transform((v) => v.trim()),
      isLandlord: z.boolean(),
    })
    .superRefine((data, ctx) => {
      if (hasPropertyChoices) {
        if (!data.companyPropertyUuid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['companyPropertyUuid'],
            message: 'Please select your property.',
          })
        }
      } else if (!data.blockName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['blockName'],
          message: 'Please enter your property.',
        })
      }

      if (useStructuredUnit) {
        if (!data.unitBlock) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['unitBlock'],
            message: `Please select your ${blockLabel.toLowerCase()}.`,
          })
        }
        if (!data.unitFlat) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['unitFlat'],
            message: `Please enter your ${flatLabel.toLowerCase()} number.`,
          })
        } else if (isNumericFlat && !/^\d+$/.test(data.unitFlat)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['unitFlat'],
            message: `Please enter numbers only for your ${flatLabel.toLowerCase()} number.`,
          })
        }
      } else if (!data.unitName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['unitName'],
          message: 'Please enter your flat or unit number.',
        })
      }
    })
}

export interface UnitDetailsFormValues {
  companyPropertyUuid: string
  blockName: string
  unitName: string
  unitBlock: string
  unitFlat: string
  isLandlord: boolean
}

interface UnitDetailsStepProps {
  company: ConnectableCompany
  defaultValues: {
    companyPropertyUuid?: string
    blockName: string
    unitName: string
    unitBlock?: string
    unitFlat?: string
    residentType: ResidentType
  }
  onChangeCompany: () => void
  onSubmitValues: (values: {
    companyPropertyUuid?: string
    blockName: string
    unitName: string
    unitBlock?: string
    unitFlat?: string
    residentType: ResidentType
  }) => void
  formId: string
}

export function UnitDetailsStep({
  company,
  defaultValues,
  onChangeCompany,
  onSubmitValues,
  formId,
}: UnitDetailsStepProps) {
  const companyProperties = useMemo(
    () => company.properties ?? [],
    [company.properties],
  )
  const hasPropertyChoices = companyProperties.length > 0

  const unitInputConfig = company.onboardingConfig?.unitInput
  const blockOptions = useMemo(
    () => getBlockOptions(unitInputConfig),
    [unitInputConfig],
  )
  const useStructuredUnit =
    unitInputConfig?.mode === 'BLOCK_DROPDOWN_AND_FLAT' && blockOptions.length > 0
  const blockLabel = unitInputConfig?.blockLabel?.trim() || 'Block'
  const flatLabel = unitInputConfig?.flatLabel?.trim() || 'Flat'
  const flatPrefix = unitInputConfig?.flatPrefix?.trim() || 'Flat'
  const isNumericFlat = unitInputConfig?.flatInputType === 'NUMERIC'
  const flatPlaceholder =
    unitInputConfig?.flatPlaceholder?.trim() ||
    (isNumericFlat ? 'e.g. 2 or 5' : 'e.g. 2, 4B or A')

  const resolver = useMemo(
    () =>
      zodResolver(
        buildUnitDetailsSchema(
          hasPropertyChoices,
          useStructuredUnit,
          blockLabel,
          flatLabel,
          isNumericFlat,
        ),
      ),
    [hasPropertyChoices, useStructuredUnit, blockLabel, flatLabel, isNumericFlat],
  )

  const initialPropertyUuid =
    defaultValues.companyPropertyUuid ||
    (companyProperties.length === 1 ? companyProperties[0].uuid : '')

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<UnitDetailsFormValues>({
    resolver,
    defaultValues: {
      companyPropertyUuid: initialPropertyUuid,
      blockName: defaultValues.blockName,
      unitName: defaultValues.unitName,
      unitBlock: defaultValues.unitBlock || '',
      unitFlat: defaultValues.unitFlat || '',
      isLandlord: defaultValues.residentType === 'LANDLORD',
    },
    mode: 'onChange',
  })

  const selectedPropertyUuid = useWatch({ control, name: 'companyPropertyUuid' })
  const blockValue = useWatch({ control, name: 'blockName' })
  const unitValue = useWatch({ control, name: 'unitName' })
  const unitBlockValue = useWatch({ control, name: 'unitBlock' })
  const unitFlatValue = useWatch({ control, name: 'unitFlat' })

  const selectedProperty = hasPropertyChoices
    ? companyProperties.find((p) => p.uuid === selectedPropertyUuid)
    : undefined

  const formattedUnitPreview =
    useStructuredUnit && unitBlockValue?.trim() && unitFlatValue?.trim()
      ? formatStructuredUnitName(unitBlockValue, unitFlatValue, flatPrefix)
      : null

  const canContinue = Boolean(
    (hasPropertyChoices ? selectedProperty : blockValue?.trim()) &&
      (useStructuredUnit
        ? unitBlockValue?.trim() &&
          unitFlatValue?.trim() &&
          (!isNumericFlat || /^\d+$/.test(unitFlatValue.trim()))
        : unitValue?.trim()),
  )

  const onSubmit = (values: UnitDetailsFormValues) => {
    const matchedProp = hasPropertyChoices
      ? companyProperties.find((p) => p.uuid === values.companyPropertyUuid)
      : undefined

    onSubmitValues({
      companyPropertyUuid: matchedProp?.uuid,
      blockName: matchedProp ? matchedProp.label : values.blockName,
      unitName: useStructuredUnit
        ? formatStructuredUnitName(values.unitBlock, values.unitFlat, flatPrefix)
        : values.unitName,
      ...(useStructuredUnit
        ? { unitBlock: values.unitBlock, unitFlat: values.unitFlat }
        : {}),
      residentType: values.isLandlord ? 'LANDLORD' : 'TENANT',
    })
  }

  return (
    <div className="company-connect">
      <div className="company-connect__selected">
        <div className="company-connect__selected-main">
          <span className="company-connect__selected-icon" aria-hidden>
            <Building2 size={18} />
          </span>
          <div className="company-connect__selected-text">
            <span className="company-connect__selected-name">{company.name}</span>
            {company.address ? (
              <span className="company-connect__selected-addr">{company.address}</span>
            ) : null}
            {company.manager ? (
              <span className="company-connect__selected-manager">
                Manager: {[company.manager.name, company.manager.email].filter(Boolean).join(' · ')}
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className="company-connect__change-btn"
          onClick={onChangeCompany}
        >
          Change
        </button>
      </div>

      <form
        id={formId}
        className="company-connect__card"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <div className="company-connect__field">
          <label
            htmlFor={hasPropertyChoices ? 'unit-property-select' : 'unit-block-input'}
            className="company-connect__label"
          >
            <span>Property</span>
          </label>
          {hasPropertyChoices ? (
            <>
              <div className="company-connect__select-wrap">
                <select
                  id="unit-property-select"
                  className={`company-connect__input company-connect__select${
                    errors.companyPropertyUuid ? ' company-connect__input--error' : ''
                  }`}
                  {...register('companyPropertyUuid')}
                >
                  <option value="">Select your property</option>
                  {companyProperties.map((prop) => (
                    <option key={prop.uuid} value={prop.uuid}>
                      {prop.label}
                    </option>
                  ))}
                </select>
                <span className="company-connect__select-icon" aria-hidden>
                  <ChevronDown size={16} />
                </span>
              </div>
              {selectedProperty?.address ? (
                <span className="company-connect__property-addr">
                  <MapPin size={13} aria-hidden />
                  <span>{selectedProperty.address}</span>
                </span>
              ) : null}
              {errors.companyPropertyUuid ? (
                <span className="company-connect__error-text">
                  {errors.companyPropertyUuid.message}
                </span>
              ) : null}
            </>
          ) : (
            <>
              <input
                id="unit-block-input"
                type="text"
                className={`company-connect__input${
                  errors.blockName ? ' company-connect__input--error' : ''
                }`}
                placeholder="e.g. Bode Thomas Court or Block C"
                {...register('blockName')}
              />
              {errors.blockName ? (
                <span className="company-connect__error-text">
                  {errors.blockName.message}
                </span>
              ) : null}
            </>
          )}
        </div>

        {useStructuredUnit ? (
          <>
            <div className="company-connect__field">
              <label htmlFor="unit-block-select" className="company-connect__label">
                <span>{blockLabel}</span>
              </label>
              <div className="company-connect__select-wrap">
                <select
                  id="unit-block-select"
                  className={`company-connect__input company-connect__select${
                    errors.unitBlock ? ' company-connect__input--error' : ''
                  }`}
                  {...register('unitBlock')}
                >
                  <option value="">Select your {blockLabel.toLowerCase()}</option>
                  {blockOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <span className="company-connect__select-icon" aria-hidden>
                  <ChevronDown size={16} />
                </span>
              </div>
              {errors.unitBlock ? (
                <span className="company-connect__error-text">
                  {errors.unitBlock.message}
                </span>
              ) : null}
            </div>

            <div className="company-connect__field">
              <label htmlFor="unit-flat-number-input" className="company-connect__label">
                <span>{flatLabel}</span>
              </label>
              <input
                id="unit-flat-number-input"
                type="text"
                inputMode={isNumericFlat ? 'numeric' : undefined}
                pattern={isNumericFlat ? '[0-9]*' : undefined}
                className={`company-connect__input${
                  errors.unitFlat ? ' company-connect__input--error' : ''
                }`}
                placeholder={flatPlaceholder}
                {...register('unitFlat', {
                  onChange: (e) => {
                    if (!isNumericFlat) return
                    const digitsOnly = e.target.value.replace(/\D+/g, '')
                    if (digitsOnly !== e.target.value) {
                      e.target.value = digitsOnly
                      setValue('unitFlat', digitsOnly, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                  },
                })}
              />
              {errors.unitFlat ? (
                <span className="company-connect__error-text">
                  {errors.unitFlat.message}
                </span>
              ) : null}
              {formattedUnitPreview ? (
                <span className="company-connect__unit-preview">
                  Will be saved as: <strong>{formattedUnitPreview}</strong>
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div className="company-connect__field">
            <label htmlFor="unit-flat-input" className="company-connect__label">
              <span>Flat / Unit number</span>
            </label>
            <input
              id="unit-flat-input"
              type="text"
              className={`company-connect__input${
                errors.unitName ? ' company-connect__input--error' : ''
              }`}
              placeholder="e.g. Flat 4B or Unit 12"
              {...register('unitName')}
            />
            {errors.unitName ? (
              <span className="company-connect__error-text">{errors.unitName.message}</span>
            ) : null}
          </div>
        )}

        <label htmlFor="unit-landlord-checkbox" className="company-connect__checkbox-row">
          <input
            id="unit-landlord-checkbox"
            type="checkbox"
            className="company-connect__checkbox-input"
            {...register('isLandlord')}
          />
          <span className="company-connect__checkbox-label">
            I&apos;m a landlord living in this unit
          </span>
        </label>

        <button
          type="submit"
          className="connect-landing__primary-btn"
          disabled={!canContinue}
        >
          Review details
        </button>
      </form>
    </div>
  )
}
