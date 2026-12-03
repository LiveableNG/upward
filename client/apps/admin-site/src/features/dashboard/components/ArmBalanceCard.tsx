import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Landmark, RefreshCcw, Clock, Wallet, TrendingUp } from 'lucide-react'
import { apiService } from '../../../services/api.service'

interface ArmBalanceCardProps {
  token: string
}

interface ArmBalanceSummary {
  liveFundYieldRatePct: number
  netAssetValue: number | null
  lastReconciledAt: string
  armSandbox?: {
    connected: boolean
    merchantId: string | null
    businessName: string | null
    merchantMembershipId: string | null
    cashWalletBalanceNaira: number
    masterPortfolioMarketValueNaira: number
    masterPortfolioCurrentBalanceNaira?: number
    masterPortfolioPendingInflowNaira?: number
    masterPortfolioPendingOutflowNaira?: number
    masterPortfolioAccruedInterestNaira?: number
    masterPortfolioUnits: number
    masterPortfolioAccountNumber?: string | null
  }
}

function formatExactNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG', {
    minimumFractionDigits: amount % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}

export const ArmBalanceCard: React.FC<ArmBalanceCardProps> = ({ token }) => {
  const [data, setData] = useState<ArmBalanceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchArmStats = useCallback(
    async (forceRefresh = false) => {
      if (!token) return
      setLoading(true)
      setError(null)
      try {
        const res = await apiService.get(
          `/admin/arm/stats${forceRefresh ? '?refresh=true' : ''}`,
          token,
        )
        if (res?.data) {
          setData(res.data)
        }
      } catch (err) {
        console.warn('Could not load ARM account balance for Admin Dashboard:', err)
        setError('Unable to load live ARM balance')
      } finally {
        setLoading(false)
      }
    },
    [token],
  )

  useEffect(() => {
    void fetchArmStats(false)
  }, [fetchArmStats])

  const sandbox = data?.armSandbox
  const settledBalance = sandbox?.masterPortfolioCurrentBalanceNaira ?? 0
  const marketValue = sandbox?.masterPortfolioMarketValueNaira ?? 0
  const cashWallet = sandbox?.cashWalletBalanceNaira ?? 0
  const pendingInflow = sandbox?.masterPortfolioPendingInflowNaira ?? 0
  const pendingOutflow = sandbox?.masterPortfolioPendingOutflowNaira ?? 0

  return (
    <div className="card" style={{ padding: '24px', marginTop: '24px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          marginBottom: '18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#059669',
            }}
          >
            <Landmark size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontWeight: 800, fontSize: '18px', color: 'var(--text)' }}>
                ARM Account Balance
              </h3>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: sandbox?.connected
                    ? 'rgba(16, 185, 129, 0.12)'
                    : 'rgba(100, 116, 139, 0.12)',
                  color: sandbox?.connected ? '#059669' : 'var(--text-muted)',
                }}
              >
                {sandbox?.connected
                  ? `Live · #${sandbox.merchantMembershipId || '3005679'}`
                  : 'Offline'}
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              ARM Money Market Fund ({data?.liveFundYieldRatePct ?? 16}% p.a.) · Deposits &amp;
              redemptions settle T+1
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void fetchArmStats(true)}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              fontSize: '12px',
            }}
          >
            <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <Link
            to="/arm-portfolio"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '12px',
              fontWeight: 700,
              color: 'var(--accent)',
              textDecoration: 'none',
            }}
          >
            <span>ARM Portfolio</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>

      {error ? (
        <div style={{ fontSize: '13px', color: 'var(--error, #dc2626)' }}>{error}</div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '12px',
          }}
        >
          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--surface2, var(--surface))',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
              }}
            >
              <Wallet size={13} /> ARM Cash Wallet
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text)', marginTop: 6 }}>
              {formatExactNaira(cashWallet)}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 2 }}>
              /wallet/balance/getbalance
            </div>
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--surface2, var(--surface))',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#059669',
                textTransform: 'uppercase',
              }}
            >
              <TrendingUp size={13} /> Settled MMF Balance
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#059669', marginTop: 6 }}>
              {formatExactNaira(settledBalance)}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 2 }}>
              Withdrawable (currentBalance)
            </div>
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--surface2, var(--surface))',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
              }}
            >
              Portfolio Market Value
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text)', marginTop: 6 }}>
              {formatExactNaira(marketValue)}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 2 }}>
              {(sandbox?.masterPortfolioUnits ?? 0).toLocaleString()} settled units
            </div>
          </div>

          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              background: 'var(--surface2, var(--surface))',
              border: '1px solid var(--border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#d97706',
                textTransform: 'uppercase',
              }}
            >
              <Clock size={13} /> Settling (T+1)
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text)', marginTop: 6 }}>
              In: {formatExactNaira(pendingInflow)}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 2 }}>
              Out: {formatExactNaira(pendingOutflow)}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
