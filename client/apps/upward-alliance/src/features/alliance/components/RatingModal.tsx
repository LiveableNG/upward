'use client'

import React, { useState } from 'react'
import { Star, MessageSquare, AlertCircle, Award } from 'lucide-react'
import { Modal, useToast } from '@upward/ui'
import { useSubmitAllianceRating } from '../hooks/useAlliance'
import { AllianceReferral } from '../types/alliance.types'

interface RatingModalProps {
  isOpen: boolean
  onClose: () => void
  referral: AllianceReferral
}

export function RatingModal({ isOpen, onClose, referral }: RatingModalProps) {
  const toast = useToast()
  const submitRatingMutation = useSubmitAllianceRating()

  const [score, setScore] = useState<number>(5)
  const [hoverScore, setHoverScore] = useState<number | null>(null)
  const [review, setReview] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)

  const handleReset = () => {
    setFormError(null)
    setReview('')
    setScore(5)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (score < 1 || score > 5) {
      setFormError('Please select a star rating between 1 and 5.')
      return
    }

    try {
      await submitRatingMutation.mutateAsync({
        referralUuid: referral.uuid,
        score,
        review: review.trim() || undefined,
      })
      toast.success('Rating submitted successfully!')
      handleReset()
    } catch (err: any) {
      const message = err.message || 'Failed to submit rating.'
      setFormError(message)
      toast.error(message)
    }
  }

  const activeRating = hoverScore !== null ? hoverScore : score

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleReset}
      title="Rate Completed Relationship"
      subtitle="Share your review for this completed transaction"
      icon={Award}
      maxWidth={480}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, width: '100%' }}>
          <button
            type="button"
            onClick={handleReset}
            className="btn btn--secondary"
            disabled={submitRatingMutation.isPending}
            style={{ height: 38, padding: '0 16px' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="alliance-rating-form"
            className="btn btn--primary"
            disabled={submitRatingMutation.isPending}
            style={{
              height: 38,
              padding: '0 20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Star size={16} />
            <span>{submitRatingMutation.isPending ? 'Submitting...' : 'Submit Rating'}</span>
          </button>
        </div>
      }
    >
      <form
        id="alliance-rating-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 4 }}
      >
        {formError && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 8,
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--danger)',
              fontSize: 13,
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{formError}</span>
          </div>
        )}

        {/* Star Rating Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            Select Overall Experience
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setScore(star)}
                onMouseEnter={() => setHoverScore(star)}
                onMouseLeave={() => setHoverScore(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 4,
                  transition: 'transform 0.1s ease',
                }}
              >
                <Star
                  size={32}
                  fill={star <= activeRating ? '#eab308' : 'transparent'}
                  color={star <= activeRating ? '#eab308' : 'var(--text-muted)'}
                />
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#eab308' }}>
            {activeRating === 5 && 'Outstanding (5/5)'}
            {activeRating === 4 && 'Very Good (4/5)'}
            {activeRating === 3 && 'Average (3/5)'}
            {activeRating === 2 && 'Poor (2/5)'}
            {activeRating === 1 && 'Terrible (1/5)'}
          </div>
        </div>

        {/* Written Review */}
        <div>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text)',
              marginBottom: 6,
            }}
          >
            <MessageSquare size={14} color="var(--text-muted)" />
            Written Review{' '}
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
              (optional)
            </span>
          </label>
          <textarea
            rows={3}
            placeholder="e.g. Prompt communication and smooth handover process."
            value={review}
            onChange={(e) => setReview(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 13,
              resize: 'vertical',
            }}
          />
        </div>
      </form>
    </Modal>
  )
}
