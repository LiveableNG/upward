'use client'

import { useEffect, useState } from 'react'

export interface EscrowCountdownState {
  remainingMs: number
  isExpired: boolean
  label: string
  shortLabel: string
}

export function formatEscrowCountdown(
  targetIso?: string | null,
  nowMs: number = Date.now(),
): EscrowCountdownState | null {
  if (!targetIso) return null
  const endMs = new Date(targetIso).getTime()
  if (!Number.isFinite(endMs)) return null

  const remainingMs = Math.max(0, endMs - nowMs)
  if (remainingMs <= 0) {
    return {
      remainingMs: 0,
      isExpired: true,
      label: 'Auto-accepting shortly',
      shortLabel: 'Auto-accepting',
    }
  }

  const totalSeconds = Math.floor(remainingMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  const pad = (n: number) => String(n).padStart(2, '0')
  const formatted = `${hours}h ${pad(minutes)}m ${pad(seconds)}s`

  return {
    remainingMs,
    isExpired: false,
    label: `${formatted} left`,
    shortLabel: `${hours}h ${pad(minutes)}m`,
  }
}

export function useEscrowNow(enabled: boolean): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    if (!enabled) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [enabled])

  return nowMs
}
