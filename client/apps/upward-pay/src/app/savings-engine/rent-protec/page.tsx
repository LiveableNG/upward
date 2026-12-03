import type { Metadata } from 'next'
import { RentProtecEconomicsPage } from '@/features/savings/components/RentProtecEconomicsPage'

export const metadata: Metadata = {
  title: 'Upward Rent Protec Unit Economics — Interactive Model',
  description:
    'Interactive dual-ledger unit economics explorer for Upward Rent Protec: T-30 active-day floors, 6-11m sensitivity matrix, AXA upfront vs T-6m carry cost, and early-exit recovery.',
}

export default function RentProtecEconomicsRoutePage() {
  return <RentProtecEconomicsPage />
}
