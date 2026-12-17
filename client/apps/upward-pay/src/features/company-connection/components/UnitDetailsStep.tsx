'use client'

import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Building2 } from 'lucide-react'
import type { ConnectableCompany, ResidentType } from '../types'

const unitDetailsSchema = z.object({
  blockName: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, {
      message: 'Please enter your property.',
    }),
  unitName: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, {
      message: 'Please enter your flat or unit number.',
    }),
  isLandlord: z.boolean(),
})

export type UnitDetailsFormValues = z.infer<typeof unitDetailsSchema>

interface UnitDetailsStepProps {
  company: ConnectableCompany
  defaultValues: {
    blockName: string
    unitName: string
    residentType: ResidentType
  }
  onChangeCompany: () => void
  onSubmitValues: (values: {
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
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<UnitDetailsFormValues>({
    resolver: zodResolver(unitDetailsSchema),
    defaultValues: {
      blockName: defaultValues.blockName,
      unitName: defaultValues.unitName,
      isLandlord: defaultValues.residentType === 'LANDLORD',
    },
    mode: 'onChange',
  })

  const blockValue = useWatch({ control, name: 'blockName' })
  const unitValue = useWatch({ control, name: 'unitName' })
  const canContinue = Boolean(blockValue?.trim() && unitValue?.trim())

  const onSubmit = (values: UnitDetailsFormValues) => {
    onSubmitValues({
      blockName: values.blockName,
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
          <label htmlFor="unit-block-input" className="company-connect__label">
            <span>Property</span>
          </label>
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
            <span className="company-connect__error-text">{errors.blockName.message}</span>
          ) : null}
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
