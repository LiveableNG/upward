'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { SetupPageShell } from '@/features/dashboard/setup/components/SetupPageShell'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import { useToast } from '@/components/common/Toast'
import {
  useCreateCompanyConnectionRequest,
  useResolveCompanyLink,
} from '../hooks/useCompanyConnection'
import {
  clearPendingConnectToken,
  readPendingConnectToken,
} from '../utils/connectContext'
import type {
  CompanyConnectionEntryMethod,
  ConnectableCompany,
  ResolvedCompanyConnection,
} from '../types'
import { CompanyCodeEntryStep } from './CompanyCodeEntryStep'
import { UnitDetailsStep } from './UnitDetailsStep'
import { ConnectionReviewStep } from './ConnectionReviewStep'
import '@/styles/company-connection.css'

type ConnectionStep = 'company' | 'unit' | 'review'

const STEP_NAMES = ['Property', 'Unit', 'Review']

export function CompanyConnectionFlow() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()

  const queryToken = searchParams.get('token') || searchParams.get('code')
  const queryLinkError = searchParams.get('linkError')

  const [pendingToken] = useState<string | null>(() => {
    if (queryToken) return queryToken
    return readPendingConnectToken()
  })

  const [step, setStep] = useState<ConnectionStep>('company')
  const [selectedCompany, setSelectedCompany] = useState<ConnectableCompany | null>(null)
  const [entryMethod, setEntryMethod] = useState<CompanyConnectionEntryMethod>('CODE')
  const [connectCodeUuid, setConnectCodeUuid] = useState<string | undefined>(undefined)
  const [blockName, setBlockName] = useState('')
  const [unitName, setUnitName] = useState('')
  const [linkErrorMessage, setLinkErrorMessage] = useState<string | null>(() => {
    if (queryLinkError === 'expired') {
      return 'This connection link is no longer active. Enter your property code to continue.'
    }
    if (queryLinkError === 'invalid') {
      return 'This connection link is not valid. Enter your property code to continue.'
    }
    return null
  })

  const linkQuery = useResolveCompanyLink(pendingToken)
  const createMutation = useCreateCompanyConnectionRequest()

  useEffect(() => {
    if (!pendingToken) return

    if (linkQuery.data) {
      setSelectedCompany(linkQuery.data.company)
      setConnectCodeUuid(linkQuery.data.connectCodeUuid)
      setEntryMethod('LINK')
      setLinkErrorMessage(null)
      setStep('unit')
      clearPendingConnectToken()
    } else if (linkQuery.isError) {
      const errMsg =
        (linkQuery.error as { message?: string })?.message ||
        'This connection link is not valid. Enter your property code to continue.'
      setLinkErrorMessage(errMsg)
      clearPendingConnectToken()
    }
  }, [pendingToken, linkQuery.data, linkQuery.isError, linkQuery.error])

  const handleCodeResolved = (resolved: ResolvedCompanyConnection) => {
    setSelectedCompany(resolved.company)
    setConnectCodeUuid(resolved.connectCodeUuid)
    setEntryMethod('CODE')
    setLinkErrorMessage(null)
    setStep('unit')
  }

  const handleCompanySelectedFromSearch = (company: ConnectableCompany) => {
    setSelectedCompany(company)
    setConnectCodeUuid(undefined)
    setEntryMethod('SEARCH')
    setLinkErrorMessage(null)
    setStep('unit')
  }

  const handleUnitSubmitted = (values: {
    blockName: string
    unitName: string
  }) => {
    setBlockName(values.blockName)
    setUnitName(values.unitName)
    setStep('review')
  }

  const handleSubmitRequest = async () => {
    if (!selectedCompany) return
    try {
      await createMutation.mutateAsync({
        companyUuid: selectedCompany.uuid,
        blockName,
        unitName,
        entryMethod,
        connectCodeUuid,
      })
      clearPendingConnectToken()
      toast.success(
        `Your request has been sent to ${selectedCompany.name}.`,
        'Connection pending',
      )
      router.replace(SETUP_PATHS.dashboard)
    } catch {
      // Error surfaced inline in ConnectionReviewStep
    }
  }

  const handleSkip = () => {
    clearPendingConnectToken()
    router.replace(SETUP_PATHS.dashboard)
  }

  const handleBack = () => {
    if (step === 'review') {
      setStep('unit')
      return
    }
    if (step === 'unit') {
      setStep('company')
      return
    }
    router.push(SETUP_PATHS.dashboard)
  }

  const stepNumber = step === 'company' ? 1 : step === 'unit' ? 2 : 3
  const title =
    step === 'company'
      ? 'Connect to your property'
      : step === 'unit'
        ? 'Your unit details'
        : 'Review and submit'
  const subtitle =
    step === 'company'
      ? 'Enter the code provided by your property manager to link your home.'
      : step === 'unit'
        ? 'Tell your manager which block and unit you live in.'
        : undefined

  const isResolvingLink = Boolean(pendingToken) && linkQuery.isLoading

  return (
    <SetupPageShell
      title={title}
      subtitle={subtitle}
      progress={{ step: stepNumber, total: 3 }}
      stepNames={STEP_NAMES}
      onBack={handleBack}
    >
      {isResolvingLink ? (
        <div className="company-connect">
          <div className="company-connect__skeleton animate-pulse" />
          <div className="company-connect__skeleton animate-pulse" />
        </div>
      ) : step === 'company' ? (
        <CompanyCodeEntryStep
          initialError={linkErrorMessage}
          onCodeResolved={handleCodeResolved}
          onCompanySelectedFromSearch={handleCompanySelectedFromSearch}
          onSkip={handleSkip}
          formId="company-code-form"
        />
      ) : step === 'unit' && selectedCompany ? (
        <UnitDetailsStep
          company={selectedCompany}
          defaultValues={{
            blockName,
            unitName,
          }}
          onChangeCompany={() => setStep('company')}
          onSubmitValues={handleUnitSubmitted}
          formId="unit-details-form"
        />
      ) : selectedCompany ? (
        <ConnectionReviewStep
          company={selectedCompany}
          blockName={blockName}
          unitName={unitName}
          isSubmitting={createMutation.isPending}
          errorMessage={
            createMutation.isError
              ? (createMutation.error as { message?: string })?.message ||
                'Could not submit your request. Please try again.'
              : null
          }
          onEditUnit={() => setStep('unit')}
          onSubmit={handleSubmitRequest}
        />
      ) : null}
    </SetupPageShell>
  )
}
