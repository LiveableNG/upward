'use client'

import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, KeyRound, Loader2 } from 'lucide-react'
import { useValidateCompanyCode } from '../hooks/useCompanyConnection'
import type { ConnectableCompany, ResolvedCompanyConnection } from '../types'
import { NoCodeFallbackSection } from './NoCodeFallbackSection'

const codeSchema = z.object({
  code: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 2, {
      message: 'Please enter your property code.',
    }),
})

type CodeFormValues = z.infer<typeof codeSchema>

interface CompanyCodeEntryStepProps {
  initialError?: string | null
  onCodeResolved: (resolved: ResolvedCompanyConnection) => void
  onCompanySelectedFromSearch: (company: ConnectableCompany) => void
  onSkip: () => void
  formId: string
  onSubmittingChange?: (submitting: boolean) => void
}

function extractErrorMessage(err: unknown): string {
  if (!err) return "We couldn't find a property matching that code. Check the code and try again."
  if (err instanceof Error && err.message) return err.message
  const data = (err as { data?: { message?: string } })?.data
  if (typeof data?.message === 'string') return data.message
  return "We couldn't find a property matching that code. Check the code and try again."
}

export function CompanyCodeEntryStep({
  initialError,
  onCodeResolved,
  onCompanySelectedFromSearch,
  onSkip,
  formId,
}: CompanyCodeEntryStepProps) {
  const validateMutation = useValidateCompanyCode()

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CodeFormValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  })

  const codeValue = useWatch({ control, name: 'code' })
  const serverError = validateMutation.isError
    ? extractErrorMessage(validateMutation.error)
    : null
  const displayBannerError = serverError || initialError

  const onSubmit = async (values: CodeFormValues) => {
    try {
      const resolved = await validateMutation.mutateAsync(values.code)
      onCodeResolved(resolved)
    } catch {
      // Error surfaced via validateMutation.error
    }
  }

  return (
    <div className="company-connect">
      {displayBannerError ? (
        <div className="company-connect__banner company-connect__banner--error" role="alert">
          <AlertCircle size={17} className="company-connect__banner-icon" aria-hidden />
          <span>{displayBannerError}</span>
        </div>
      ) : null}

      <form
        id={formId}
        className="company-connect__card"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <div className="company-connect__field">
          <label htmlFor="estate-code-input" className="company-connect__label">
            <span>Property code</span>
          </label>
          <div className="company-connect__input-wrap">
            <span className="company-connect__input-icon" aria-hidden>
              {validateMutation.isPending ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <KeyRound size={17} />
              )}
            </span>
            <input
              id="estate-code-input"
              type="text"
              className={`company-connect__input company-connect__input--with-icon company-connect__input--code${
                errors.code || serverError ? ' company-connect__input--error' : ''
              }`}
              placeholder="Enter code from your property manager"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              disabled={validateMutation.isPending}
              {...register('code')}
            />
          </div>
          {errors.code ? (
            <span className="company-connect__error-text">{errors.code.message}</span>
          ) : (
            <span className="company-connect__hint">
              Enter the code shared by your property manager. Spaces and letter case don&apos;t matter.
            </span>
          )}
        </div>

        <button
          type="submit"
          className="connect-landing__primary-btn"
          disabled={validateMutation.isPending || !codeValue?.trim()}
        >
          {validateMutation.isPending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Checking code…</span>
            </>
          ) : (
            <span>Continue</span>
          )}
        </button>
      </form>

      <NoCodeFallbackSection
        onSelectCompany={onCompanySelectedFromSearch}
        onSkip={onSkip}
      />
    </div>
  )
}
