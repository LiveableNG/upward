'use client'

import React from 'react'
import { ArrowDownToLine, ArrowRight, Check } from 'lucide-react'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'

export interface SoftUpdateBottomSheetProps {
  currentVersion: string
  latestVersion: string
  title?: string | null
  message?: string | null
  releaseNotes?: string[] | null
  storeUrl: string
  fallbackStoreUrl?: string
  onDismiss: () => void
}

export const SoftUpdateBottomSheet: React.FC<SoftUpdateBottomSheetProps> = ({
  latestVersion,
  title,
  message,
  releaseNotes,
  storeUrl,
  fallbackStoreUrl,
  onDismiss,
}) => {
  const handleUpdate = () => {
    try {
      window.location.href = storeUrl
      if (fallbackStoreUrl) {
        setTimeout(() => {
          window.open(fallbackStoreUrl, '_blank')
        }, 1200)
      }
    } catch {
      if (fallbackStoreUrl) {
        window.open(fallbackStoreUrl, '_blank')
      }
    }
  }

  const defaultNotes = [
    'Faster one-tap card checkout.',
    'Instant rent receipt generation and sharing.',
    'Enhanced security and reliability updates.',
  ]

  const notes = releaseNotes && releaseNotes.length > 0 ? releaseNotes : defaultNotes

  return (
    <BottomSheetModal
      isOpen={true}
      onClose={onDismiss}
      maxWidth="sm"
      title={
        <div className="app-update-sheet__title-row">
          <span>{title || 'A new version is available'}</span>
          {latestVersion && (
            <span className="app-update-sheet__version-badge">Version {latestVersion}</span>
          )}
        </div>
      }
      subtitle={
        message ||
        'Update Upward Pay to get the latest improvements and a smoother experience.'
      }
      icon={<ArrowDownToLine size={20} strokeWidth={2.2} color="var(--clay)" />}
      footer={
        <div className="app-update-sheet__actions" style={{ marginTop: 0, width: '100%' }}>
          <button
            type="button"
            onClick={handleUpdate}
            className="app-update-sheet__btn-primary"
          >
            <span>Update now</span>
            <ArrowRight size={16} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="app-update-sheet__btn-secondary"
          >
            Later
          </button>
        </div>
      }
    >
      <div className="app-update-sheet__body" style={{ marginTop: 0 }}>
        <span className="app-update-sheet__section-title">What’s new</span>
        <ul className="app-update-sheet__highlights" role="list">
          {notes.map((note, idx) => (
            <li key={idx} className="app-update-sheet__highlight-item">
              <span className="app-update-sheet__highlight-icon" aria-hidden="true">
                <Check size={11} strokeWidth={3} />
              </span>
              <span className="app-update-sheet__highlight-text">{note}</span>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheetModal>
  )
}
