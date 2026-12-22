'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  PiggyBank,
  ShoppingBasket,
} from 'lucide-react'

interface Pillar {
  id: 'apartments' | 'savings' | 'loans' | 'produce'
  brand: 'forest' | 'clay'
  tabLabel: string
  eyebrow: string
  title: string
  accentWord: string
  description: string
  bullets: string[]
  ctaLabel: string
  ctaHref: string
  secondaryLabel?: string
  secondaryHref?: string
  badge?: string
  image: string
  imageAlt: string
  icon: React.ComponentType<{ size?: number }>
}

const PILLARS: Pillar[] = [
  {
    id: 'apartments',
    brand: 'forest',
    tabLabel: 'Verified Apartments',
    eyebrow: 'Upward Alliance',
    title: 'Move into verified homes,',
    accentWord: 'zero guesswork.',
    description:
      'Browse real apartments represented by accredited Nigerian property managers. See transparent total packages upfront, sign your tenancy digitally, and pay securely with no fake agents or surprise fees.',
    bullets: [
      'Every listing backed by a verified property manager or NIESV-accredited firm',
      'Full breakdown of rent, service charge, and caution before you commit',
      'Digital tenancy agreements and instant verified rent receipts',
    ],
    ctaLabel: 'Browse Apartments',
    ctaHref: '/alliance',
    secondaryLabel: 'Request a Home',
    secondaryHref: '/request-a-home',
    image: '/images/landing/pillar-apartments.jpg',
    imageAlt: 'Sunlit modern apartment living room verified on Upward Alliance',
    icon: Building2,
  },
  {
    id: 'savings',
    brand: 'clay',
    tabLabel: 'Rent Savings Vault',
    eyebrow: 'Upward Pay · Rent Savings',
    title: 'Build your next rent',
    accentWord: 'month by month.',
    description:
      'Stop scrambling when annual rent comes due. Automate monthly deposits into your dedicated Rent Vault, earn competitive money-market yields backed by ARM, and settle your landlord in one tap.',
    bullets: [
      'Dedicated virtual account number for effortless monthly rent transfers',
      'Competitive daily yield accrual backed by regulated asset management',
      'Direct one-tap landlord payout when your renewal date arrives',
    ],
    ctaLabel: 'Start a Rent Vault',
    ctaHref: '/signup',
    image: '/images/landing/pillar-savings.jpg',
    imageAlt: 'Young Nigerian professional managing automated rent savings on Upward',
    icon: PiggyBank,
  },
  {
    id: 'loans',
    brand: 'clay',
    tabLabel: 'Flexible Rent Loans',
    eyebrow: 'Upward Pay · Flexible Rent',
    title: 'Pay rent on your terms,',
    accentWord: 'not all at once.',
    description:
      'Your verified rent history unlocks structured, low-cost rent financing. Split annual rent into manageable monthly, quarterly, or bi-annual installments backed by your Upward Rent Score.',
    bullets: [
      'Transparent, fair monthly or quarterly repayment plans with no hidden fees',
      'Pre-qualify automatically as you pay rent and save on Upward',
      'Works seamlessly with verified Upward Alliance apartments',
    ],
    ctaLabel: 'Build Your Eligibility',
    ctaHref: '/signup',
    secondaryLabel: 'How It Works',
    secondaryHref: '/how-it-works',
    badge: 'Rolling Out Soon',
    image: '/attachments/upwardPay-dashboard.png',
    imageAlt: 'Upward Pay dashboard showing Rent Score and flexible rent eligibility',
    icon: CalendarClock,
  },
  {
    id: 'produce',
    brand: 'clay',
    tabLabel: 'Groceries',
    eyebrow: 'Upward Pay · Groceries',
    title: 'Everyday groceries,',
    accentWord: 'delivered to your estate.',
    description:
      'Life at home is more than paying rent. Order fresh groceries, pantry staples, and curated household essentials delivered straight to your estate on scheduled community market days.',
    bullets: [
      'Direct-from-source groceries at transparent, fair market prices',
      'Scheduled estate delivery windows tailored to your community',
      'Save toward household goals and track every order inside Upward Pay',
    ],
    ctaLabel: 'Explore Upward Pay',
    ctaHref: '/signup',
    image: '/images/landing/pillar-produce.jpg',
    imageAlt: 'Woven basket of fresh groceries on a modern kitchen counter',
    icon: ShoppingBasket,
  },
]

export function EcosystemShowcase() {
  const [activeId, setActiveId] = useState<Pillar['id']>('apartments')
  const active = PILLARS.find((p) => p.id === activeId) ?? PILLARS[0]!

  return (
    <section className="landing-section landing-section--oat" id="ecosystem">
      <div className="landing-container">
        <div className="landing-section-head">
          <span className="landing-eyebrow">One Connected Ecosystem</span>
          <h2 className="landing-h2">
            Everything around your home, <em className="landing-accent">in one place.</em>
          </h2>
          <p className="landing-lead">
            Upward has grown far beyond rent tracking. Find a verified apartment, save toward
            renewal, unlock flexible rent financing, and shop groceries for your home.
          </p>
        </div>

        {/* Interactive Pillar Tabs */}
        <div className="landing-tabs" role="tablist" aria-label="Upward ecosystem features">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon
            const isActive = pillar.id === activeId
            return (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveId(pillar.id)}
                className={`landing-tab ${
                  isActive ? `landing-tab--active-${pillar.brand}` : ''
                }`}
              >
                <Icon size={16} />
                <span>{pillar.tabLabel}</span>
              </button>
            )
          })}
        </div>

        {/* Active Pillar Panel */}
        <div
          key={active.id}
          className={`landing-pillar-panel landing-pillar-panel--${active.brand}`}
          role="tabpanel"
        >
          <div className="landing-pillar-panel__media">
            <img
              src={active.image}
              alt={active.imageAlt}
              className="landing-pillar-panel__img"
            />
          </div>

          <div className="landing-pillar-panel__body">
            <div className="landing-pillar-panel__meta">
              <span
                className={`landing-eyebrow ${
                  active.brand === 'forest' ? 'landing-eyebrow--forest' : ''
                }`}
              >
                {active.eyebrow}
              </span>
              {active.badge && <span className="landing-status-pill">{active.badge}</span>}
            </div>

            <h3 className="landing-h3">
              {active.title}{' '}
              <em
                className={`landing-accent ${
                  active.brand === 'forest' ? 'landing-accent--forest' : ''
                }`}
              >
                {active.accentWord}
              </em>
            </h3>

            <p className="landing-pillar-panel__desc">{active.description}</p>

            <ul className="landing-check-list">
              {active.bullets.map((bullet) => (
                <li key={bullet}>
                  <CheckCircle2
                    size={17}
                    className={`landing-check-list__icon ${
                      active.brand === 'forest' ? 'landing-check-list__icon--forest' : ''
                    }`}
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>

            <div className="landing-pillar-panel__actions">
              <Link
                href={active.ctaHref}
                className={`landing-btn ${
                  active.brand === 'forest' ? 'landing-btn--forest' : 'landing-btn--primary'
                }`}
              >
                <span>{active.ctaLabel}</span>
                <ArrowRight size={16} />
              </Link>
              {active.secondaryLabel && active.secondaryHref && (
                <Link href={active.secondaryHref} className="landing-btn landing-btn--ghost">
                  {active.secondaryLabel}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
