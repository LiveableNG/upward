'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { SetupPageShell } from '@/features/dashboard/setup/components/SetupPageShell'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import { useToast } from '@/components/common/Toast'
import {
  useCompanyConnectionStatus,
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
  ResidentType,
  ResolvedCompanyConnection,
} from '../types'
import { CompanyCodeEntryStep } from './CompanyCodeEntryStep'
import { UnitDetailsStep } from './UnitDetailsStep'
import { ConnectionReviewStep } from './ConnectionReviewStep'
import '@/styles/company-connection.css'

type ConnectionStep = 'company' | 'unit' | 'review'

const STEP_NAMES = ['Community', 'Unit', 'Review']

export function CompanyConnectionFlow() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()

  const queryToken = searchParams.get('token') || searchParams.get('code')
  const queryLinkError = searchParams.get('linkError')
  const isEditMode = searchParams.get('mode') === 'edit'

  const [pendingToken] = useState<string | null>(() => {
    if (queryToken) return queryToken
    return readPendingConnectToken()
  })

  const [stepOverride, setStepOverride] = useState<ConnectionStep | null>(null)
  const [companyOverride, setCompanyOverride] = useState<ConnectableCompany | null>(null)
  const [entryMethodOverride, setEntryMethodOverride] = useState<CompanyConnectionEntryMethod | null>(null)
  const [connectCodeUuidOverride, setConnectCodeUuidOverride] = useState<string | undefined>(undefined)
  const [companyPropertyUuid, setCompanyPropertyUuid] = useState<string | undefined>(undefined)
  const [blockName, setBlockName] = useState('')
  const [unitName, setUnitName] = useState('')
  const [unitBlock, setUnitBlock] = useState('')
  const [unitFlat, setUnitFlat] = useState('')
  const [residentType, setResidentType] = useState<ResidentType>('TENANT')
  const [linkErrorDismissed, setLinkErrorDismissed] = useState(false)
  const [hasHydratedEdit, setHasHydratedEdit] = useState(false)

  const linkQuery = useResolveCompanyLink(pendingToken)
  const statusQuery = useCompanyConnectionStatus(isEditMode)
  const createMutation = useCreateCompanyConnectionRequest()

  useEffect(() => {
    if (!pendingToken) return
    if (linkQuery.data || linkQuery.isError) {
      clearPendingConnectToken()
    }
  }, [pendingToken, linkQuery.data, linkQuery.isError])

  useEffect(() => {
    if (!isEditMode || hasHydratedEdit || pendingToken) return
    if (statusQuery.isLoading) return

    const latest = statusQuery.data?.latest
    if (!latest || latest.status === 'APPROVED') {
      setHasHydratedEdit(true)
      return
    }

    setCompanyOverride(latest.company)
    setEntryMethodOverride(latest.entryMethod ?? 'SEARCH')
    setCompanyPropertyUuid(latest.companyPropertyUuid ?? undefined)
    setBlockName(latest.blockName ?? '')
    setUnitName(latest.unitName ?? '')
    setResidentType(latest.residentType ?? 'TENANT')

    const unitCfg = latest.company.onboardingConfig?.unitInput
    if (unitCfg?.mode === 'BLOCK_DROPDOWN_AND_FLAT' && latest.unitName) {
      const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const blockPrefix = unitCfg.blockPrefix?.trim() || 'Block'
      const flatPrefix = unitCfg.flatPrefix?.trim() || 'Flat'
      const match = latest.unitName
        .trim()
        .match(
          new RegExp(
            `^(${escapeRegExp(blockPrefix)}\\s+\\S+)\\s+${escapeRegExp(flatPrefix)}\\s+(.+)$`,
            'i',
          ),
        )
      if (match) {
        setUnitBlock(match[1].trim())
        setUnitFlat(match[2].trim())
      }
    }

    setStepOverride('unit')
    setHasHydratedEdit(true)
  }, [isEditMode, hasHydratedEdit, pendingToken, statusQuery.isLoading, statusQuery.data])

  const resolvedFromLink = pendingToken ? linkQuery.data : undefined
  const selectedCompany = companyOverride ?? resolvedFromLink?.company ?? null
  const connectCodeUuid = companyOverride ? connectCodeUuidOverride : resolvedFromLink?.connectCodeUuid
  const entryMethod: CompanyConnectionEntryMethod =
    entryMethodOverride ?? (resolvedFromLink ? 'LINK' : 'CODE')
  const step: ConnectionStep = stepOverride ?? (resolvedFromLink ? 'unit' : 'company')

  const linkErrorMessage = (() => {
    if (linkErrorDismissed) return null
    if (queryLinkError === 'expired') {
      return 'This connection link is no longer active. Enter your community code to continue.'
    }
    if (queryLinkError === 'invalid') {
      return 'This connection link is not valid. Enter your community code to continue.'
    }
    if (pendingToken && linkQuery.isError) {
      return (
        (linkQuery.error as { message?: string })?.message ||
        'This connection link is not valid. Enter your community code to continue.'
      )
    }
    return null
  })()

  const handleCodeResolved = (resolved: ResolvedCompanyConnection) => {
    setCompanyOverride(resolved.company)
    setConnectCodeUuidOverride(resolved.connectCodeUuid)
    setCompanyPropertyUuid(undefined)
    setBlockName('')
    setUnitBlock('')
    setUnitFlat('')
    setUnitName('')
    setEntryMethodOverride('CODE')
    setLinkErrorDismissed(true)
    setStepOverride('unit')
  }

  const handleCompanySelectedFromSearch = (company: ConnectableCompany) => {
    setCompanyOverride(company)
    setConnectCodeUuidOverride(undefined)
    setCompanyPropertyUuid(undefined)
    setBlockName('')
    setUnitBlock('')
    setUnitFlat('')
    setUnitName('')
    setEntryMethodOverride('SEARCH')
    setLinkErrorDismissed(true)
    setStepOverride('unit')
  }

  const handleUnitSubmitted = (values: {
    companyPropertyUuid?: string
    blockName: string
    unitName: string
    unitBlock?: string
    unitFlat?: string
    residentType: ResidentType
  }) => {
    setCompanyPropertyUuid(values.companyPropertyUuid)
    setBlockName(values.blockName)
    setUnitName(values.unitName)
    setUnitBlock(values.unitBlock || '')
    setUnitFlat(values.unitFlat || '')
    setResidentType(values.residentType)
    setStepOverride('review')
  }

  const handleSubmitRequest = async () => {
    if (!selectedCompany) return
    try {
      await createMutation.mutateAsync({
        companyUuid: selectedCompany.uuid,
        companyPropertyUuid,
        blockName,
        unitName,
        ...(unitBlock && unitFlat ? { unitBlock, unitFlat } : {}),
        residentType,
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
      setStepOverride('unit')
      return
    }
    if (step === 'unit') {
      setStepOverride('company')
      return
    }
    router.push(SETUP_PATHS.dashboard)
  }

  const stepNumber = step === 'company' ? 1 : step === 'unit' ? 2 : 3
  const title =
    step === 'company'
      ? 'Connect to your community'
      : step === 'unit'
        ? 'Your unit details'
        : 'Review and submit'
  const subtitle =
    step === 'company'
      ? 'Enter the code provided by your community manager to link your home.'
      : step === 'unit'
        ? 'Tell your manager which property and unit you live in.'
        : undefined

  const isResolvingLink =
    (Boolean(pendingToken) && linkQuery.isLoading) ||
    (isEditMode && !hasHydratedEdit && !pendingToken && statusQuery.isLoading)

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
            companyPropertyUuid,
            blockName,
            unitName,
            unitBlock,
            unitFlat,
            residentType,
          }}
          onChangeCompany={() => setStepOverride('company')}
          onSubmitValues={handleUnitSubmitted}
          formId="unit-details-form"
        />
      ) : selectedCompany ? (
        <ConnectionReviewStep
          company={selectedCompany}
          blockName={blockName}
          unitName={unitName}
          residentType={residentType}
          isSubmitting={createMutation.isPending}
          errorMessage={
            createMutation.isError
              ? (createMutation.error as { message?: string })?.message ||
                'Could not submit your request. Please try again.'
              : null
          }
          onEditUnit={() => setStepOverride('unit')}
          onSubmit={handleSubmitRequest}
        />
      ) : null}
    </SetupPageShell>
  )
}
