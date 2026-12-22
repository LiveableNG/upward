import React from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  GraduationCap,
  Home,
  KeyRound,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { MarketingHeader } from '@/components/layout/marketing-header'
import { MarketingFooter } from '@/components/layout/marketing-footer'
import { EcosystemShowcase } from '@/components/landing/EcosystemShowcase'
import { FeaturedApartments } from '@/components/landing/FeaturedApartments'
import { StoreButtons } from '@/components/landing/StoreButtons'
import { Reveal } from '@/components/landing/Reveal'
import { fetchPublicListings } from '@/lib/alliance'
import '@/styles/landing.css'

export const revalidate = 120

const PARTNER_LOGOS = [
  { src: '/assets/diya.png', alt: 'Diya Fatimilehin & Co.' },
  { src: '/assets/megamound.png', alt: 'Megamound' },
  { src: '/assets/estate-links.png', alt: 'Estate Links' },
  { src: '/assets/rydal-mews.jpg', alt: 'Rydal Mews' },
  { src: '/assets/remita.png', alt: 'Remita' },
  { src: '/assets/kuda.svg', alt: 'Kuda' },
  { src: '/assets/piggyvest.png', alt: 'PiggyVest' },
  { src: '/assets/glovo.png', alt: 'Glovo' },
]

const AUDIENCES = [
  {
    brand: 'clay' as const,
    role: 'Upward Pay · For Renters',
    title: 'Rent smarter, save effortlessly, live better.',
    description:
      'Find verified apartments, automate monthly rent savings, build your Rent Passport for flexible rent financing, and get groceries delivered to your estate.',
    image: '/attachments/family.png',
    ctaLabel: 'Create Free Account',
    ctaHref: '/signup',
    icon: Home,
  },
  {
    brand: 'forest' as const,
    role: 'Upward PM · For Landlords',
    title: 'Vetted tenants and predictable rent collection.',
    description:
      'Screen tenants with real verified rent history, receive rent payouts on time, and protect your property investment with zero paperwork headaches.',
    image: '/attachments/landlord-signup.png',
    ctaLabel: 'Explore For Landlords',
    ctaHref: '/for-landlord',
    icon: KeyRound,
  },
  {
    brand: 'forest' as const,
    role: 'Upward PM & Alliance · For Managers',
    title: 'List once, co-broker transparently, automate payouts.',
    description:
      'Publish verified inventory to Upward Alliance, track co-broker referrals, automate landlord and agency split settlements, and manage your entire portfolio.',
    image: '/attachments/pm-dashboard.png',
    ctaLabel: 'Explore Upward PM',
    ctaHref: '/for-pm',
    icon: Building2,
  },
]

const TESTIMONIALS = [
  {
    quote:
      'Saving for rent used to stress me out every November. With my Upward Rent Vault, my rent was ready two months early, and my landlord was paid in one click.',
    name: 'Tunde Adebayo',
    role: 'Software Engineer · Lekki, Lagos',
    avatar: '/attachments/testimonials/user1.png',
  },
  {
    quote:
      'Finding a genuine apartment without getting burned by inspection fees felt impossible until I used Upward. Everything from the total package to my receipt was transparent.',
    name: 'Chidinma Okafor',
    role: 'Product Designer · Yaba, Lagos',
    avatar: '/attachments/testimonials/user2.png',
  },
  {
    quote:
      'Between verified rent payments and our estate grocery deliveries, Upward has quietly become part of how my household runs every month.',
    name: 'Ibrahim Musa',
    role: 'Finance Lead · Ikeja GRA, Lagos',
    avatar: '/attachments/testimonials/user3.png',
  },
]

export default async function HomePage() {
  const { items: liveApartments } = await fetchPublicListings({ limit: 3 }).catch(() => ({
    items: [],
  }))

  return (
    <div className="landing-page">
      <MarketingHeader />

      <main>
        {/* 1. Editorial Split Hero */}
        <section className="landing-hero">
          <div className="landing-container landing-hero__grid">
            <div className="landing-hero__content">
              <span className="landing-eyebrow">Built for Modern African Living</span>
              <h1 className="landing-h1">
                Your home, your rent, your life,{' '}
                <em className="landing-accent">moving upward.</em>
              </h1>
              <p className="landing-hero__lead">
                Find verified apartments, automate monthly rent savings, unlock flexible rent
                financing with your Rent Score, and shop groceries delivered to your estate.
              </p>

              <div className="landing-hero__actions">
                <Link href="/signup" className="landing-btn landing-btn--primary landing-btn--lg">
                  <span>Get Started Free</span>
                  <ArrowRight size={17} />
                </Link>
                <Link
                  href="/alliance"
                  className="landing-btn landing-btn--forest-outline landing-btn--lg"
                >
                  <Building2 size={17} />
                  <span>Explore Apartments</span>
                </Link>
              </div>

              <div className="landing-hero__stores">
                <StoreButtons />
              </div>
            </div>

            <div className="landing-hero__visual">
              <div className="landing-hero__frame">
                <img
                  src="/images/landing/hero-home.jpg"
                  alt="Happy Nigerian couple relaxing in a sunlit modern Lagos apartment"
                  className="landing-hero__img"
                />

                {/* Floating Glass Proof Cards */}
                <div className="landing-hero__card landing-hero__card--top">
                  <div className="landing-hero__card-icon">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <span className="landing-hero__card-label">Upward Rent Score</span>
                    <strong className="landing-hero__card-value">785 · Verified</strong>
                  </div>
                </div>

                <div className="landing-hero__card landing-hero__card--bottom">
                  <div className="landing-hero__card-icon landing-hero__card-icon--clay">
                    <TrendingUp size={18} />
                  </div>
                  <div>
                    <span className="landing-hero__card-label">Rent Savings Vault</span>
                    <strong className="landing-hero__card-value">₦1,850,000 Saved</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Trusted Partners Strip */}
        <section className="landing-partners" aria-label="Trusted partners and ecosystem">
          <div className="landing-container">
            <p className="landing-partners__label">
              Trusted by leading property managers, estates &amp; financial partners across Nigeria
            </p>
            <div className="landing-partners__grid">
              {PARTNER_LOGOS.map((logo) => (
                <div key={logo.alt} className="landing-partners__item">
                  <img src={logo.src} alt={logo.alt} loading="lazy" />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Interactive 4-Pillar Ecosystem Showcase */}
        <EcosystemShowcase />

        {/* 4. Live Verified Apartments Entry Point (/alliance) */}
        <FeaturedApartments listings={liveApartments} />

        {/* 5. Rent Passport & Financial Credibility */}
        <section className="landing-section landing-section--oat">
          <div className="landing-container landing-split">
            <Reveal className="landing-split__copy">
              <span className="landing-eyebrow">Your Financial Passport</span>
              <h2 className="landing-h2">
                Every rent payment builds <em className="landing-accent">real credibility.</em>
              </h2>
              <p className="landing-lead landing-lead--left">
                Rent is your largest recurring expense, and it should work in your favor. Upward
                turns verified rent payments and vault savings into a portable Rent Passport
                recognized by landlords and lenders.
              </p>

              <ul className="landing-check-list">
                <li>
                  <CheckCircle2 size={17} className="landing-check-list__icon" />
                  <span>Instant verified rent receipts and digital tenancy vault</span>
                </li>
                <li>
                  <CheckCircle2 size={17} className="landing-check-list__icon" />
                  <span>Live Upward Score that unlocks flexible rent &amp; low-cost loans</span>
                </li>
                <li>
                  <CheckCircle2 size={17} className="landing-check-list__icon" />
                  <span>Shareable credibility profile to get approved for better homes faster</span>
                </li>
              </ul>

              <div className="landing-split__actions">
                <Link href="/how-it-works" className="landing-btn landing-btn--primary">
                  <span>See How Your Score Works</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </Reveal>

            <Reveal delayMs={100} className="landing-split__visual">
              <div className="landing-device-card">
                <img
                  src="/attachments/upwardPay-dashboard.png"
                  alt="Upward Pay mobile dashboard displaying Rent Score, Rent Vault, and verified home status"
                  className="landing-device-card__img"
                  loading="lazy"
                />
              </div>
            </Reveal>
          </div>
        </section>

        {/* 6. Built for Everyone in Housing */}
        <section className="landing-section">
          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">Built for the Entire Housing Ecosystem</span>
              <h2 className="landing-h2">
                Designed for <em className="landing-accent">every side of the lease.</em>
              </h2>
              <p className="landing-lead">
                Whether you&apos;re renting your next apartment, managing a portfolio of estates,
                or collecting rent as a landlord, Upward connects everyone on one trusted rail.
              </p>
            </div>

            <div className="landing-audience-grid">
              {AUDIENCES.map((item, idx) => {
                const Icon = item.icon
                return (
                  <Reveal key={item.role} delayMs={idx * 80}>
                    <div className="landing-audience-card">
                      <div className="landing-audience-card__media">
                        <img src={item.image} alt={item.role} loading="lazy" />
                      </div>
                      <div className="landing-audience-card__body">
                        <div
                          className={`landing-audience-card__role ${
                            item.brand === 'forest' ? 'landing-audience-card__role--forest' : ''
                          }`}
                        >
                          <Icon size={15} />
                          <span>{item.role}</span>
                        </div>
                        <h3 className="landing-audience-card__title">{item.title}</h3>
                        <p className="landing-audience-card__desc">{item.description}</p>
                        <Link
                          href={item.ctaHref}
                          className={`landing-audience-card__link ${
                            item.brand === 'forest' ? 'landing-audience-card__link--forest' : ''
                          }`}
                        >
                          <span>{item.ctaLabel}</span>
                          <ArrowRight size={15} />
                        </Link>
                      </div>
                    </div>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </section>

        {/* 7. Upward Academy Spotlight */}
        <section className="landing-section landing-section--compact">
          <div className="landing-container">
            <Reveal>
              <div className="landing-academy-banner">
                <div className="landing-academy-banner__copy">
                  <div className="landing-academy-banner__badge">
                    <GraduationCap size={16} />
                    <span>Upward Academy</span>
                  </div>
                  <h2 className="landing-h2 landing-h2--sm">
                    Build a certified career in{' '}
                    <em className="landing-accent">property management &amp; brokerage.</em>
                  </h2>
                  <p className="landing-academy-banner__desc">
                    Join our Real Estate Executive Business Course or our Free Landlord Programme
                    for practical Nigerian real estate training backed by industry leaders.
                  </p>
                </div>
                <div className="landing-academy-banner__actions">
                  <Link href="/academy" className="landing-btn landing-btn--primary">
                    <span>Explore Upward Academy</span>
                    <ArrowRight size={16} />
                  </Link>
                  <Link href="/academy/landlord" className="landing-btn landing-btn--ghost">
                    Free Landlord Programme
                  </Link>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 8. Testimonials */}
        <section className="landing-section landing-section--oat">
          <div className="landing-container">
            <div className="landing-section-head">
              <span className="landing-eyebrow">Community Stories</span>
              <h2 className="landing-h2">
                Loved by renters <em className="landing-accent">across Nigeria.</em>
              </h2>
            </div>

            <div className="landing-testimonials-grid">
              {TESTIMONIALS.map((t, idx) => (
                <Reveal key={t.name} delayMs={idx * 80}>
                  <figure className="landing-quote-card">
                    <div className="landing-quote-card__icon" aria-hidden="true">
                      <Award size={18} />
                    </div>
                    <blockquote className="landing-quote-card__text">
                      &ldquo;{t.quote}&rdquo;
                    </blockquote>
                    <figcaption className="landing-quote-card__author">
                      <img src={t.avatar} alt={t.name} loading="lazy" />
                      <div>
                        <strong>{t.name}</strong>
                        <span>{t.role}</span>
                      </div>
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 9. Final CTA Band (Warm Light Oat + Clay Surface) */}
        <section className="landing-section">
          <div className="landing-container">
            <Reveal>
              <div className="landing-cta-band">
                <span className="landing-eyebrow">Start Moving Upward</span>
                <h2 className="landing-cta-band__title">
                  Ready for a better way to <em className="landing-accent">rent, save &amp; live?</em>
                </h2>
                <p className="landing-cta-band__desc">
                  Join thousands of Nigerian renters, landlords, and property managers building
                  financial credibility and better homes on Upward.
                </p>

                <div className="landing-cta-band__actions">
                  <Link href="/signup" className="landing-btn landing-btn--primary landing-btn--lg">
                    <span>Create Free Account</span>
                    <ArrowRight size={17} />
                  </Link>
                  <Link
                    href="/alliance"
                    className="landing-btn landing-btn--forest-outline landing-btn--lg"
                  >
                    <Building2 size={17} />
                    <span>Explore Apartments</span>
                  </Link>
                </div>

                <div className="landing-cta-band__stores">
                  <StoreButtons centered />
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  )
}
