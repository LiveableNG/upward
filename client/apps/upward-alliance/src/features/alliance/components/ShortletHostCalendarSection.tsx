'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  CalendarOff,
  Trash2,
  Zap,
  ShieldCheck,
  Users,
  ArrowUpRight,
} from 'lucide-react'
import { useToast } from '@upward/ui'
import { useUpdateAllianceListing } from '../hooks/useAlliance'
import type {
  AllianceListing,
  AllianceShortletBlockedRange,
  HostShortletBookingSummary,
} from '../types/alliance.types'

interface ShortletHostCalendarSectionProps {
  listing: AllianceListing
  isArchived?: boolean
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

export function ShortletHostCalendarSection({
  listing,
  isArchived = false,
}: ShortletHostCalendarSectionProps) {
  const toast = useToast()
  const updateMutation = useUpdateAllianceListing()

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const now = useMemo(() => new Date(), [])
  const [viewYear, setViewYear] = useState(now.getUTCFullYear())
  const [viewMonth, setViewMonth] = useState(now.getUTCMonth())

  const [selectStart, setSelectStart] = useState<string | null>(null)
  const [selectEnd, setSelectEnd] = useState<string | null>(null)
  const [blockNote, setBlockNote] = useState('')

  const shortletConfig = listing.shortletConfig || {}
  const instantBookEnabled = !shortletConfig.requireHostApproval
  const blockedDates: AllianceShortletBlockedRange[] = Array.isArray(shortletConfig.blockedDates)
    ? shortletConfig.blockedDates
    : []
  const upcomingBookings: HostShortletBookingSummary[] = Array.isArray(listing.shortletBookings)
    ? listing.shortletBookings
    : []

  const activeBlockedDates = useMemo(
    () => blockedDates.filter((b) => b.endDate >= todayIso),
    [blockedDates, todayIso],
  )

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(viewYear, viewMonth, 1))
    return dt.toLocaleDateString('en-NG', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  }, [viewYear, viewMonth])

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay()
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate()
    const cells: Array<{ iso: string; day: number } | null> = []
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null)
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ iso: toIsoDate(viewYear, viewMonth, d), day: d })
    }
    return cells
  }, [viewYear, viewMonth])

  const getDayStatus = (iso: string): 'BOOKED' | 'BLOCKED' | 'FREE' => {
    const isBooked = upcomingBookings.some(
      (b) => iso >= b.checkInDate && iso < b.checkOutDate,
    )
    if (isBooked) return 'BOOKED'
    const isBlocked = activeBlockedDates.some(
      (b) => iso >= b.startDate && iso < b.endDate,
    )
    if (isBlocked) return 'BLOCKED'
    return 'FREE'
  }

  const handleDayClick = (iso: string) => {
    if (isArchived || iso < todayIso) return
    const status = getDayStatus(iso)
    if (status === 'BOOKED') {
      toast.info('That date already has a confirmed guest stay.')
      return
    }

    if (!selectStart || (selectStart && selectEnd)) {
      setSelectStart(iso)
      setSelectEnd(null)
      return
    }

    if (iso < selectStart) {
      setSelectStart(iso)
      setSelectEnd(null)
      return
    }

    if (iso === selectStart) {
      // Single-night block
      setSelectEnd(addDaysIso(iso, 1))
      return
    }

    // Exclusive checkout = clicked day + 1 night so clicking 12 & 14 blocks nights of 12, 13, 14
    setSelectEnd(addDaysIso(iso, 1))
  }

  const handleToggleInstantBook = async () => {
    if (isArchived || updateMutation.isPending) return
    const nextRequireApproval = instantBookEnabled
    try {
      await updateMutation.mutateAsync({
        uuid: listing.uuid,
        payload: {
          shortletConfig: {
            ...shortletConfig,
            requireHostApproval: nextRequireApproval,
          },
        },
      })
      toast.success(
        nextRequireApproval
          ? 'Host approval enabled — you will confirm requests before guests pay.'
          : 'Instant Book enabled — guests can book open dates immediately.',
      )
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update booking mode')
    }
  }

  const handleBlockSelectedDates = async () => {
    if (!selectStart || isArchived || updateMutation.isPending) return
    const endDate = selectEnd || addDaysIso(selectStart, 1)

    const bookedConflict = upcomingBookings.find(
      (b) => b.checkInDate < endDate && b.checkOutDate > selectStart,
    )
    if (bookedConflict) {
      toast.error(
        `Range overlaps confirmed stay for ${bookedConflict.guestName} (${formatShortDate(bookedConflict.checkInDate)} – ${formatShortDate(bookedConflict.checkOutDate)}).`,
      )
      return
    }

    const newBlock: AllianceShortletBlockedRange = {
      id: `blk_${Date.now()}`,
      startDate: selectStart,
      endDate,
      note: blockNote.trim() || null,
    }

    try {
      await updateMutation.mutateAsync({
        uuid: listing.uuid,
        payload: {
          shortletConfig: {
            ...shortletConfig,
            blockedDates: [...activeBlockedDates, newBlock],
          },
        },
      })
      setSelectStart(null)
      setSelectEnd(null)
      setBlockNote('')
      toast.success(`Blocked ${formatShortDate(selectStart)} – ${formatShortDate(endDate)}`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to block dates')
    }
  }

  const handleUnblock = async (blockId: string) => {
    if (isArchived || updateMutation.isPending) return
    const next = activeBlockedDates.filter((b) => b.id !== blockId)
    try {
      await updateMutation.mutateAsync({
        uuid: listing.uuid,
        payload: {
          shortletConfig: {
            ...shortletConfig,
            blockedDates: next,
          },
        },
      })
      toast.success('Dates opened for booking')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to unblock dates')
    }
  }

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const effectiveEnd = selectStart ? selectEnd || addDaysIso(selectStart, 1) : null
  const formatMoney = (amount: number, currency = 'NGN') => {
    const sym = currency === 'USD' ? '$' : currency === 'GBP' ? '£' : '₦'
    return `${sym}${Math.round(amount).toLocaleString()}`
  }

  return (
    <div className="ds-section" style={{ gap: 18 }}>
      <div className="ds-section__header" style={{ alignItems: 'center' }}>
        <div>
          <h2 className="ds-section__title">Availability &amp; bookings</h2>
          <p className="ds-section__sub">
            Block offline WhatsApp or Airbnb dates so guests never double-book.
          </p>
        </div>
      </div>

      {/* Booking Mode Control Row */}
      <div
        className="alliance-switch-row"
        style={{
          alignItems: 'center',
          paddingBottom: 14,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ color: instantBookEnabled ? 'var(--clay)' : 'var(--text-muted)', marginTop: 2 }}>
            {instantBookEnabled ? <Zap size={16} /> : <ShieldCheck size={16} />}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>
              {instantBookEnabled ? 'Instant Book is on' : 'Host approval required'}
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {instantBookEnabled
                ? 'Guests pay immediately for open dates and receive their Booking Pass.'
                : 'Guests request dates first; you confirm availability before payment.'}
            </span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={instantBookEnabled}
          aria-label="Toggle Instant Book"
          disabled={isArchived || updateMutation.isPending}
          className={`alliance-toggle ${instantBookEnabled ? 'alliance-toggle--on' : ''}`}
          onClick={handleToggleInstantBook}
        >
          <span className="alliance-toggle__thumb" />
        </button>
      </div>

      {/* Interactive Month Calendar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button
            type="button"
            className="ds-neutral-btn"
            style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
            onClick={goPrevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
            {monthLabel}
          </span>
          <button
            type="button"
            className="ds-neutral-btn"
            style={{ width: 32, height: 32, padding: 0, justifyContent: 'center' }}
            onClick={goNextMonth}
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        {/* Weekday Header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: 4,
            textAlign: 'center',
          }}
        >
          {WEEKDAYS.map((w, idx) => (
            <span
              key={idx}
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--text-muted)',
                padding: '4px 0',
              }}
            >
              {w}
            </span>
          ))}
        </div>

        {/* Days Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: 4,
          }}
        >
          {calendarCells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} />
            const isPast = cell.iso < todayIso
            const status = getDayStatus(cell.iso)
            const inSelected =
              Boolean(selectStart && effectiveEnd) &&
              cell.iso >= selectStart! &&
              cell.iso < effectiveEnd!

            let bg = 'transparent'
            let color = 'var(--text)'
            let textDecoration = 'none'
            let border = '1px solid transparent'

            if (isPast) {
              color = 'var(--text-muted)'
            } else if (status === 'BOOKED') {
              bg = 'rgba(22, 163, 74, 0.14)'
              color = '#166534'
              border = '1px solid rgba(22, 163, 74, 0.28)'
            } else if (status === 'BLOCKED') {
              bg = 'var(--surface, #f5f4f0)'
              color = 'var(--text-muted)'
              textDecoration = 'line-through'
            }

            if (inSelected) {
              bg = 'var(--clay, #d97757)'
              color = '#ffffff'
              border = '1px solid var(--clay, #d97757)'
              textDecoration = 'none'
            }

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={isArchived || isPast}
                onClick={() => handleDayClick(cell.iso)}
                style={{
                  height: 36,
                  borderRadius: 8,
                  border,
                  background: bg,
                  color,
                  fontSize: 12.5,
                  fontWeight: status === 'BOOKED' || inSelected ? 700 : 500,
                  textDecoration,
                  opacity: isPast ? 0.4 : 1,
                  cursor: isArchived || isPast ? 'default' : 'pointer',
                  fontFamily: 'inherit',
                  transition: 'background 0.12s ease',
                }}
                title={
                  status === 'BOOKED'
                    ? 'Confirmed guest stay'
                    : status === 'BLOCKED'
                      ? 'Blocked by host'
                      : 'Tap to select dates to block'
                }
              >
                {cell.day}
              </button>
            )
          })}
        </div>

        {/* Minimal Legend */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            fontSize: 11.5,
            color: 'var(--text-muted)',
            paddingTop: 4,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: 'rgba(22, 163, 74, 0.25)',
                border: '1px solid rgba(22, 163, 74, 0.5)',
              }}
            />
            Confirmed stay
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: 'var(--surface, #eceae4)',
                border: '1px solid var(--border)',
              }}
            />
            Blocked offline
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: 'var(--clay, #d97757)',
              }}
            />
            Selected to block
          </span>
        </div>

        {/* Quick Block Action Bar (appears when host selects dates) */}
        {selectStart && effectiveEnd && !isArchived && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 10,
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>
              {formatShortDate(selectStart)} – {formatShortDate(effectiveEnd)}
            </div>
            <input
              type="text"
              className="form-input"
              placeholder="Optional note (e.g. WhatsApp booking)"
              value={blockNote}
              onChange={(e) => setBlockNote(e.target.value)}
              style={{ flex: 1, minWidth: 160, height: 34, fontSize: 12.5 }}
            />
            <button
              type="button"
              className="btn btn--primary"
              disabled={updateMutation.isPending}
              onClick={handleBlockSelectedDates}
              style={{ height: 34, padding: '0 14px', fontSize: 12.5 }}
            >
              <CalendarOff size={13} />
              <span>{updateMutation.isPending ? 'Saving...' : 'Block dates'}</span>
            </button>
            <button
              type="button"
              className="ds-text-btn"
              onClick={() => {
                setSelectStart(null)
                setSelectEnd(null)
                setBlockNote('')
              }}
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Upcoming Confirmed Stays */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
            Upcoming stays ({upcomingBookings.length})
          </span>
          <Link href="/referrals" className="ds-text-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <span>All leads</span>
            <ArrowUpRight size={12} />
          </Link>
        </div>

        {upcomingBookings.length === 0 ? (
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
            No confirmed upcoming stays yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {upcomingBookings.map((stay) => (
              <div
                key={stay.offerUuid}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 0',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text)' }}>{stay.guestName}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>
                      {formatShortDate(stay.checkInDate)} – {formatShortDate(stay.checkOutDate)} ·{' '}
                      {stay.nightsCount} night{stay.nightsCount > 1 ? 's' : ''}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Users size={11} />
                      {stay.guestsCount}
                    </span>
                  </span>
                </div>
                <span style={{ fontWeight: 700, color: '#166534', whiteSpace: 'nowrap' }}>
                  {formatMoney(stay.totalPackageAmount, stay.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Host-Blocked Offline Dates */}
      {activeBlockedDates.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
            Blocked dates ({activeBlockedDates.length})
          </span>
          {activeBlockedDates.map((blk) => (
            <div
              key={blk.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                padding: '7px 0',
                borderBottom: '1px solid var(--border)',
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <span style={{ fontWeight: 600, color: 'var(--text)' }}>
                  {formatShortDate(blk.startDate)} – {formatShortDate(blk.endDate)}
                </span>
                {blk.note && (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{blk.note}</span>
                )}
              </div>
              {!isArchived && (
                <button
                  type="button"
                  className="ds-text-btn"
                  disabled={updateMutation.isPending}
                  onClick={() => handleUnblock(blk.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}
                >
                  <Trash2 size={12} />
                  <span>Unblock</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
