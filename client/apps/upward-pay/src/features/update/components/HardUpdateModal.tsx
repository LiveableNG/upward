'use client'

import React from 'react'
import { ArrowDownToLine, ArrowRight, Check, ShieldAlert } from 'lucide-react'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'

export interface HardUpdateModalProps {
  currentVersion: string
  latestVersion: string
  title?: string | null
  message?: string | null
  releaseNotes?: string[] | null
  storeUrl: string
  fallbackStoreUrl?: string
  isMaintenance?: boolean
}

export const HardUpdateModal: React.FC<HardUpdateModalProps> = ({
  currentVersion,
  latestVersion,
  title,
  message,
  releaseNotes,
  storeUrl,
  fallbackStoreUrl,
  isMaintenance,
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
    'Critical security and reliability updates.',
    'Upgraded instant rent payment pipeline.',
    'Improved rental credibility scoring algorithms.',
  ]

  const notes = releaseNotes && releaseNotes.length > 0 ? releaseNotes : defaultNotes
  const resolvedTitle = title || (isMaintenance ? 'System Maintenance' : 'Update Required')
  const resolvedSubtitle =
    message ||
    (isMaintenance
      ? 'Our infrastructure is undergoing scheduled upgrades to serve you better. Please check back shortly.'
      : `Your current version (${currentVersion}) is no longer supported. Please update to version ${latestVersion} to continue using Upward Pay securely.`)

  return (
    <BottomSheetModal
      isOpen={true}
      onClose={() => {}}
      showClose={false}
      showHandle={false}
      closeOnOverlayClick={false}
      closeOnEscape={false}
      maxWidth="sm"
      title={
        <div className="app-update-sheet__title-row">
          <span>{resolvedTitle}</span>
          <span className="app-update-sheet__version-badge">
            {isMaintenance ? 'Maintenance' : `Version ${latestVersion}`}
          </span>
        </div>
      }
      subtitle={resolvedSubtitle}
      icon={
        isMaintenance ? (
          <ShieldAlert size={20} strokeWidth={2.2} color="#f59e0b" />
        ) : (
          <ArrowDownToLine size={20} strokeWidth={2.2} color="var(--clay)" />
        )
      }
      footer={
        <div className="app-update-sheet__actions" style={{ marginTop: 0, width: '100%' }}>
          {!isMaintenance ? (
            <button
              type="button"
              onClick={handleUpdate}
              className="app-update-sheet__btn-primary"
            >
              <span>Update now</span>
              <ArrowRight size={16} strokeWidth={2.2} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="app-update-sheet__btn-primary"
            >
              <span>Retry connection</span>
            </button>
          )}
        </div>
      }
    >
      {!isMaintenance && (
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
      )}
    </BottomSheetModal>
  )
}
