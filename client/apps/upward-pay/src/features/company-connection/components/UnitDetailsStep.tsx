'use client'

import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Building2, ChevronDown, MapPin } from 'lucide-react'
import type { ConnectableCompany, ResidentType } from '../types'

function buildUnitDetailsSchema(hasPropertyChoices: boolean) {
  return z
    .object({
      companyPropertyUuid: z.string(),
      blockName: z.string().transform((v) => v.trim()),
      unitName: z
        .string()
        .transform((v) => v.trim())
        .refine((v) => v.length > 0, {
          message: 'Please enter your flat or unit number.',
        }),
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
    })
}

export interface UnitDetailsFormValues {
  companyPropertyUuid: string
  blockName: string
  unitName: string
  isLandlord: boolean
}

interface UnitDetailsStepProps {
  company: ConnectableCompany
  defaultValues: {
    companyPropertyUuid?: string
    blockName: string
    unitName: string
    residentType: ResidentType
  }
  onChangeCompany: () => void
  onSubmitValues: (values: {
    companyPropertyUuid?: string
    blockName: string
    unitName: string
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

  const resolver = useMemo(
    () => zodResolver(buildUnitDetailsSchema(hasPropertyChoices)),
    [hasPropertyChoices],
  )

  const initialPropertyUuid =
    defaultValues.companyPropertyUuid ||
    (companyProperties.length === 1 ? companyProperties[0].uuid : '')

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<UnitDetailsFormValues>({
    resolver,
    defaultValues: {
      companyPropertyUuid: initialPropertyUuid,
      blockName: defaultValues.blockName,
      unitName: defaultValues.unitName,
      isLandlord: defaultValues.residentType === 'LANDLORD',
    },
    mode: 'onChange',
  })

  const selectedPropertyUuid = useWatch({ control, name: 'companyPropertyUuid' })
  const blockValue = useWatch({ control, name: 'blockName' })
  const unitValue = useWatch({ control, name: 'unitName' })

  const selectedProperty = hasPropertyChoices
    ? companyProperties.find((p) => p.uuid === selectedPropertyUuid)
    : undefined

  const canContinue = Boolean(
    (hasPropertyChoices ? selectedProperty : blockValue?.trim()) &&
      unitValue?.trim(),
  )

  const onSubmit = (values: UnitDetailsFormValues) => {
    const matchedProp = hasPropertyChoices
      ? companyProperties.find((p) => p.uuid === values.companyPropertyUuid)
      : undefined

    onSubmitValues({
      companyPropertyUuid: matchedProp?.uuid,
      blockName: matchedProp ? matchedProp.label : values.blockName,
      unitName: values.unitName,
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
