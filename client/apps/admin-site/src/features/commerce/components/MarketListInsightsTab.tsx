import React, { useEffect, useState, useCallback } from 'react'
import {
  ClipboardList,
  RefreshCw,
  CalendarClock,
  Users,
  Package,
  TrendingUp,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { apiService } from '../../../services/api.service'

interface MarketListInsightsData {
  summary: {
    activeCycleKey: string
    activeDeliveryAt: string
    activeCutoffAt: string
    nextCycleKey: string
    cutoffHoursBeforeDelivery: number
    deliveryDaysOfMonth: number[]
    activeTenantsCount: number
    totalUnpaidItemsCount: number
    totalUnpaidValueKobo: string
    totalLockedSavingsKobo: string
    paidCycleOrdersCount: number
    paidCycleValueKobo: string
  }
  vendors: Array<{
    id: number
    name: string
    slug: string
    deliveryDaysOfMonth: number[]
    cutoffHoursBeforeDelivery: number
    deliveryScheduleNote?: string | null
  }>
  productDemand: Array<{
    offeringId: number
    title: string
    packSize: string | null
    subcategory: string | null
    vendorName: string
    currentPriceNgn: number
    unpaidListQuantity: number
    unpaidTenantCount: number
    paidOrderQuantity: number
    totalDemandQuantity: number
    estimatedUnpaidValueKobo: string
  }>
  tenantLists: Array<{
    userId: number
    userUuid: string
    tenantName: string
    tenantEmail: string
    tenantPhone: string
    cycleKey: string
    cycleDeliveryAt?: string
    cycleCutoffAt: string
    totalItemsCount: number
    subtotalKobo: string
    savingsKobo: string
    lastUpdatedAt: string
    items: Array<{
      offeringId: number
      title: string
      packSize: string | null
      quantity: number
      lockedQuantity: number
      lockedUnitPriceKobo: string
      currentUnitPriceKobo: string
      lineTotalKobo: string
      savingsKobo: string
      priceStatus: string
      updatedAt: string
    }>
  }>
}

function formatNgnFromKobo(koboStr: string): string {
  const naira = Math.round(Number(koboStr || 0) / 100)
  return `₦${naira.toLocaleString('en-NG')}`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-NG', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

interface MarketListInsightsTabProps {
  token?: string
  refreshTrigger?: number
}

export const MarketListInsightsTab: React.FC<MarketListInsightsTabProps> = ({
  token,
  refreshTrigger = 0,
}) => {
  const [data, setData] = useState<MarketListInsightsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [subView, setSubView] = useState<'DEMAND' | 'TENANTS'>('DEMAND')
  const [expandedUserId, setExpandedUserId] = useState<number | null>(null)

  const loadInsights = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const effectiveToken =
        token ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('admin_token') || localStorage.getItem('token') || undefined
          : undefined)
      const res = await apiService.get('/admin/commerce/market-lists', effectiveToken)
      const payload = res?.data?.summary ? res.data : res?.summary ? res : null
      setData(payload)
    } catch (err: any) {
      console.error('Failed to load Market List insights:', err)
      setError(err?.message || 'Failed to load Market List data')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadInsights()
  }, [loadInsights, refreshTrigger])

  if (loading && !data) {
    return (
      <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading live Market Lists &amp; demand insights...
      </div>
    )
  }

  const summary = data?.summary

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '13px',
          }}
        >
          {error}
        </div>
      )}
      {/* Active Cycle Banner */}
      {summary && (
        <div
          style={{
            padding: '16px 20px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(217,119,87,0.12), rgba(217,119,87,0.03))',
            border: '1px solid rgba(217,119,87,0.28)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <CalendarClock size={22} style={{ color: 'var(--accent, #d97757)' }} />
            <div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text)' }}>
                Active Cycle: {formatDate(summary.activeDeliveryAt)} (Days:{' '}
                {summary.deliveryDaysOfMonth.join(' & ')})
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Payment &amp; Price-Lock Cutoff: <strong>{formatDate(summary.activeCutoffAt)}</strong>{' '}
                ({summary.cutoffHoursBeforeDelivery}h before delivery)
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadInsights()}
            disabled={loading}
            style={{ height: '34px', fontSize: '12.5px', gap: '6px' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Live Data</span>
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '14px',
          }}
        >
          <div className="card" style={{ padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12 }}>
              <Users size={15} />
              <span>Tenants with Active Lists</span>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: 6 }}>
              {summary.activeTenantsCount}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 2 }}>
              {summary.totalUnpaidItemsCount} unpaid unit(s) queued
            </div>
          </div>

          <div className="card" style={{ padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12 }}>
              <ClipboardList size={15} />
              <span>Unpaid Market List Pipeline</span>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: 6 }}>
              {formatNgnFromKobo(summary.totalUnpaidValueKobo)}
            </div>
            <div style={{ fontSize: '12px', color: '#047857', marginTop: 2 }}>
              Locked savings: {formatNgnFromKobo(summary.totalLockedSavingsKobo)}
            </div>
          </div>

          <div className="card" style={{ padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12 }}>
              <TrendingUp size={15} />
              <span>Paid Orders This Cycle</span>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, marginTop: 6 }}>
              {formatNgnFromKobo(summary.paidCycleValueKobo)}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 2 }}>
              {summary.paidCycleOrdersCount} confirmed order(s)
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation: Product Demand vs Live Tenant Lists */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          className={`btn ${subView === 'DEMAND' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('DEMAND')}
          style={{ height: '36px', fontSize: '13px', gap: '6px' }}
        >
          <Package size={14} />
          <span>Product Demand ({data?.productDemand.length || 0})</span>
        </button>
        <button
          type="button"
          className={`btn ${subView === 'TENANTS' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('TENANTS')}
          style={{ height: '36px', fontSize: '13px', gap: '6px' }}
        >
          <Users size={14} />
          <span>Live Tenant Lists ({data?.tenantLists.length || 0})</span>
        </button>
      </div>

      {/* Product Demand Table */}
      {subView === 'DEMAND' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '12px' }}>Item &amp; Pack</th>
                <th style={{ textAlign: 'left', padding: '12px' }}>Category</th>
                <th style={{ textAlign: 'right', padding: '12px' }}>Current Price</th>
                <th style={{ textAlign: 'right', padding: '12px' }}>In Lists (Unpaid)</th>
                <th style={{ textAlign: 'right', padding: '12px' }}>Paid (Cycle)</th>
                <th style={{ textAlign: 'right', padding: '12px' }}>Total Demand</th>
                <th style={{ textAlign: 'right', padding: '12px' }}>Unpaid Value</th>
              </tr>
            </thead>
            <tbody>
              {(data?.productDemand || []).length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No tenants have added items to their Market List yet for this cycle.
                  </td>
                </tr>
              ) : (
                data!.productDemand.map((row) => (
                  <tr key={row.offeringId} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px' }}>
                      <div style={{ fontWeight: 600 }}>{row.title}</div>
                      {row.packSize && (
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          {row.packSize} · {row.vendorName}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                      {row.subcategory || '—'}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 600 }}>
                      ₦{row.currentPriceNgn.toLocaleString('en-NG')}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right' }}>
                      <strong>{row.unpaidListQuantity}</strong>{' '}
                      <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        ({row.unpaidTenantCount} tenant{row.unpaidTenantCount === 1 ? '' : 's'})
                      </span>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', color: '#047857', fontWeight: 700 }}>
                      {row.paidOrderQuantity}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800 }}>
                      {row.totalDemandQuantity}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 600 }}>
                      {formatNgnFromKobo(row.estimatedUnpaidValueKobo)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Live Tenant Lists View */}
      {subView === 'TENANTS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {(data?.tenantLists || []).length === 0 ? (
            <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No active tenant Market Lists yet.
            </div>
          ) : (
            data!.tenantLists.map((tenant) => {
              const isExpanded = expandedUserId === tenant.userId
              return (
                <div key={tenant.userId} className="card" style={{ padding: '14px 16px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      gap: '12px',
                    }}
                    onClick={() => setExpandedUserId(isExpanded ? null : tenant.userId)}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px' }}>{tenant.tenantName}</span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: 'rgba(182, 91, 55, 0.1)',
                            color: 'var(--clay, #C2501F)',
                            border: '1px solid rgba(182, 91, 55, 0.24)',
                          }}
                        >
                          <CalendarClock size={11} />
                          <span>
                            Delivery:{' '}
                            {formatDate(tenant.cycleDeliveryAt || `${tenant.cycleKey}T09:00:00+01:00`)}
                          </span>
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {[tenant.tenantEmail, tenant.tenantPhone].filter(Boolean).join(' · ')}
                        {tenant.cycleCutoffAt ? ` · Cutoff ${formatDate(tenant.cycleCutoffAt)}` : ''}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700, fontSize: '14px' }}>
                          {formatNgnFromKobo(tenant.subtotalKobo)}
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          {tenant.totalItemsCount} item(s)
                        </div>
                      </div>
                      {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                      {tenant.items.map((it) => (
                        <div
                          key={it.offeringId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 0',
                            fontSize: '12.5px',
                          }}
                        >
                          <div>
                            <strong>
                              {it.quantity}× {it.title}
                            </strong>{' '}
                            {it.packSize && (
                              <span style={{ color: 'var(--text-muted)' }}>({it.packSize})</span>
                            )}
                            {it.priceStatus === 'LOCKED_PROTECTED' && (
                              <span
                                style={{
                                  marginLeft: 8,
                                  fontSize: 11,
                                  color: '#047857',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <Lock size={10} />
                                {it.lockedQuantity} locked @ {formatNgnFromKobo(it.lockedUnitPriceKobo)}
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: 600 }}>
                            {formatNgnFromKobo(it.lineTotalKobo)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
