'use client'

import { useRouter } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { BottomSheetModal } from '@/components/common/BottomSheetModal'
import type { DashboardFeatureSectionView } from '../hooks/useDashboardFeatureSections'

interface FeaturesBottomSheetProps {
  isOpen: boolean
  onClose: () => void
  sections: DashboardFeatureSectionView[]
}

export function FeaturesBottomSheet({ isOpen, onClose, sections }: FeaturesBottomSheetProps) {
  const router = useRouter()

  const handleSelect = (href?: string) => {
    if (!href) return
    onClose()
    router.push(href)
  }

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      title="Features"
      subtitle="Insurance, benefits, documents, and tools for your tenancy."
      maxWidth="md"
    >
      <div className="features-sheet__content" style={{ padding: 0 }}>
        {sections.map((section) => (
          <section key={section.id} className="features-sheet__section">
            <p className="features-sheet__section-label">{section.label}</p>
            <div className="features-sheet__list">
              {section.items.map((item) => {
                const Icon = item.icon
                const isDisabled = !item.href

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`features-sheet__item${isDisabled ? ' features-sheet__item--disabled' : ''}`}
                    onClick={() => handleSelect(item.href)}
                    disabled={isDisabled}
                  >
                    <span
                      className={`features-sheet__item-icon features-sheet__item-icon--${item.tone}`}
                    >
                      <Icon size={18} />
                    </span>
                    <span className="features-sheet__item-body">
                      <span className="features-sheet__item-head">
                        <span className="features-sheet__item-title">{item.title}</span>
                        {item.comingSoon ? (
                          <span className="features-sheet__item-soon">Soon</span>
                        ) : item.badge ? (
                          <span className="features-sheet__item-badge">{item.badge}</span>
                        ) : null}
                      </span>
                      <span className="features-sheet__item-desc">{item.description}</span>
                    </span>
                    {!isDisabled ? <ChevronRight size={16} className="features-sheet__item-chevron" /> : null}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </BottomSheetModal>
  )
}
