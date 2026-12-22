'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Building,
  ChevronRight,
  FileText,
  Lock,
  MessageSquareWarning,
  Receipt,
  UserRound,
} from 'lucide-react'
import { PayPageShell } from '@/features/dashboard/components/payment/PayPageShell'
import { SETUP_PATHS } from '@/features/dashboard/setup/setupPaths'
import { usePendingPayments } from '@/features/dashboard/hooks/useDashboard'
import { useSavingsInterest } from '@/features/savings/context/SavingsInterestContext'
import { useRentVault } from '@/features/savings/hooks/useRentSavings'
import { useCompanyConnectionStatus } from '@/features/company-connection/hooks/useCompanyConnection'
import { ConnectionStatusCard } from '@/features/company-connection/components/ConnectionStatusCard'
import { useSelectedProperty } from '../context/MyHomePropertyContext'
import {
  useActiveVisitors,
  useComplaints,
  useDocuments,
  usePendingBills,
} from '../hooks/useMyHome'
import { getRentInfo } from '../utils/rentInfo'
import { resolveTenancyAction } from '../utils/tenancyAction'
import { TenancyCard } from './TenancyCard'

function SummaryRow({
  icon,
  title,
  preview,
  href,
  locked = false,
}: {
  icon: React.ReactNode
  title: string
  preview?: string
  href?: string
  locked?: boolean
}) {
  const content = (
    <>
      <span className="my-home__summary-icon">{icon}</span>
      <span className="my-home__summary-body">
        <span className="my-home__summary-title-row">
          <span className="my-home__summary-title">{title}</span>
        </span>
        {preview ? <span className="my-home__summary-preview">{preview}</span> : null}
      </span>
      {locked ? (
        <span className="my-home__lock-pill">
          <Lock size={13} aria-hidden />
          <span>Locked</span>
        </span>
      ) : href ? (
        <ChevronRight size={18} className="my-home__summary-chevron" />
      ) : null}
    </>
  )

  if (href && !locked) {
    return (
      <Link href={href} className="my-home__summary">
        {content}
      </Link>
    )
  }

  return (
    <div
      className={`my-home__summary my-home__summary--static${
        locked ? ' my-home__summary--locked' : ''
      }`}
      aria-disabled={locked || undefined}
    >
      {content}
    </div>
  )
}

export function MyHomeScreen() {
  const router = useRouter()
  const { properties, selected, selectedUuid, setSelectedUuid } = useSelectedProperty()
  const { data: connectionStatus } = useCompanyConnectionStatus()
  const latestConnection = connectionStatus?.latest ?? null

  const isPropertyLocked = Boolean(
    selected && !selected.isApproved && latestConnection && latestConnection.status !== 'APPROVED',
  )
  const isSelectedLandlord = selected?.residentType === 'LANDLORD'
  const activeQueryUuid = isPropertyLocked ? null : selectedUuid

  const complaints = useComplaints(activeQueryUuid)
  const visitors = useActiveVisitors(activeQueryUuid)
  const pendingBills = usePendingBills(activeQueryUuid)
  const documents = useDocuments(activeQueryUuid)

  const { isSavingsDisabled } = useSavingsInterest()
  const { data: vault } = useRentVault(
    !isSavingsDisabled && !isPropertyLocked && !isSelectedLandlord && Boolean(selectedUuid),
  )
  const { data: pendingPayments } = usePendingPayments()

  const latestComplaint = complaints.data?.data[0]
  const latestVisitor = visitors.data?.data[0]
  const latestDocument = documents.data?.data[0]
  const billCount = pendingBills.data?.data?.length ?? 0
  const documentCount = documents.data?.meta?.total ?? documents.data?.data?.length ?? 0

  const handleBack = () => {
    if (typeof window !== 'undefined') {
      const returnTo = new URLSearchParams(window.location.search).get('returnTo')
      if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
        router.push(returnTo)
        return
      }
    }
    router.push('/dashboard')
  }

  const tenancyAction = useMemo(() => {
    if (!selected || isPropertyLocked) return null
    return resolveTenancyAction({
      propertyUuid: selected.uuid,
      residentType: selected.residentType,
      pendingBillsCount: billCount,
      rentInfo: getRentInfo(selected.rentStartDate, selected.rentEndDate),
      rentAmount: selected.rentAmount,
      vault,
      isSavingsDisabled,
      pendingPayments: pendingPayments ?? [],
    })
  }, [selected, isPropertyLocked, billCount, vault, isSavingsDisabled, pendingPayments])

  if (properties.length === 0 && !latestConnection) {
    return (
      <PayPageShell title="My Home" showBack onBack={handleBack}>
        <div className="my-home__empty-state">
          <div className="my-home__empty-icon">
            <Building size={24} />
          </div>
          <h3>Connect to your community</h3>
          <p>
            Enter your community code to link your property and unit and access your home features here.
          </p>
          <button
            type="button"
            className="my-home__empty-btn"
            onClick={() => router.push(SETUP_PATHS.connect)}
          >
            Connect to your community
          </button>
        </div>
      </PayPageShell>
    )
  }

  if (isPropertyLocked || (properties.length === 0 && latestConnection)) {
    return (
      <PayPageShell title="My Home" showBack onBack={() => router.push('/dashboard')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <ConnectionStatusCard connection={latestConnection} compact />

          <div className="my-home__actions">
            <SummaryRow
              icon={<MessageSquareWarning size={18} />}
              title="Complaints"
              preview="Available once your manager confirms your unit"
              locked
            />
            <SummaryRow
              icon={<UserRound size={18} />}
              title="Visitors"
              preview="Available once your manager confirms your unit"
              locked
            />
            <SummaryRow
              icon={<Receipt size={18} />}
              title="Payments"
              preview="Available once your manager confirms your unit"
              locked
            />
            <SummaryRow
              icon={<FileText size={18} />}
              title="Documents"
              preview="Available once your manager confirms your unit"
              locked
            />
          </div>
        </div>
      </PayPageShell>
    )
  }

  if (!selected || !selectedUuid) {
    return (
      <PayPageShell title="My Home" showBack onBack={handleBack}>
        <div className="my-home-list__loading">
          <span className="my-home-list__spinner" />
        </div>
      </PayPageShell>
    )
  }

  return (
    <PayPageShell title="My Home" showBack onBack={handleBack}>
      <TenancyCard
        property={selected}
        properties={properties}
        selectedUuid={selectedUuid}
        onSelectProperty={setSelectedUuid}
        action={tenancyAction}
      />

      <div className="my-home__actions">
        <SummaryRow
          icon={<MessageSquareWarning size={18} />}
          title="Complaints"
          preview={
            latestComplaint ? `${latestComplaint.category} · ${latestComplaint.status}` : 'Tap to view all'
          }
          href="/dashboard/my-home/complaints"
        />

        <SummaryRow
          icon={<UserRound size={18} />}
          title="Visitors"
          preview={
            latestVisitor ? `${latestVisitor.visitor_name} · ${latestVisitor.status}` : 'Tap to view all'
          }
          href="/dashboard/my-home/visitors"
        />

        <SummaryRow
          icon={<Receipt size={18} />}
          title="Payments"
          preview={
            billCount > 0
              ? `${billCount} bill${billCount === 1 ? '' : 's'} due`
              : isSelectedLandlord
                ? 'Service charge & estate dues'
                : 'View history & pay bills'
          }
          href="/dashboard/my-home/payments"
        />

        <SummaryRow
          icon={<FileText size={18} />}
          title="Documents"
          preview={
            latestDocument
              ? latestDocument.is_custom
                ? latestDocument.document_subject || 'Tap to view all'
                : latestDocument.name
              : documentCount > 0
                ? `${documentCount} document${documentCount === 1 ? '' : 's'}`
                : 'Tap to view all'
          }
          href="/dashboard/my-home/documents"
        />
      </div>
    </PayPageShell>
  )
}
