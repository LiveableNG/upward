import React from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Bath, BedDouble, MapPin, ShieldCheck } from 'lucide-react'
import { type PublicAllianceListingCard } from '@/lib/alliance'
import { Reveal } from './Reveal'

interface FeaturedApartmentsProps {
  listings: PublicAllianceListingCard[]
}

function formatPrice(amount?: number | null, currency?: string | null) {
  if (amount == null || Number.isNaN(amount)) return 'Price on request'
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: currency || 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}

const FALLBACK_CARDS = [
  {
    id: 'fallback-1',
    title: 'Sunlit 2-Bedroom Serviced Apartment',
    location: 'Lekki Phase 1, Lagos',
    priceLabel: '₦4,500,000 / yr',
    beds: 2,
    baths: 2,
    image: '/images/landing/pillar-apartments.jpg',
    href: '/alliance',
  },
  {
    id: 'fallback-2',
    title: 'Contemporary 3-Bedroom Family Home',
    location: 'Ikoyi, Lagos',
    priceLabel: '₦9,200,000 / yr',
    beds: 3,
    baths: 3,
    image: '/images/landing/hero-home.jpg',
    href: '/alliance',
  },
  {
    id: 'fallback-3',
    title: 'Modern 1-Bedroom Executive Studio',
    location: 'Yaba, Lagos',
    priceLabel: '₦2,200,000 / yr',
    beds: 1,
    baths: 1,
    image: '/images/landing/pillar-savings.jpg',
    href: '/alliance',
  },
]

export function FeaturedApartments({ listings }: FeaturedApartmentsProps) {
  const hasLive = listings.length > 0

  return (
    <section className="landing-section" id="apartments">
      <div className="landing-container">
        <div className="landing-apartments-head">
          <div>
            <span className="landing-eyebrow landing-eyebrow--forest">
              Upward Alliance Marketplace
            </span>
            <h2 className="landing-h2">
              Verified apartments,{' '}
              <em className="landing-accent landing-accent--forest">ready for move-in.</em>
            </h2>
            <p className="landing-lead landing-lead--left">
              Explore real homes managed by vetted property managers across Nigeria. Every listing
              supports verified digital agreements and rent credit tracking.
            </p>
          </div>

          <Link href="/alliance" className="landing-btn landing-btn--forest-outline">
            <span>Browse All Apartments</span>
            <ArrowRight size={16} />
          </Link>
        </div>

        <div className="landing-apartments-grid">
          {hasLive
            ? listings.slice(0, 3).map((item, idx) => {
                const location = [item.city, item.state].filter(Boolean).join(', ') || 'Nigeria'
                const cover = item.primaryMedia?.publicUrl || '/images/landing/pillar-apartments.jpg'
                return (
                  <Reveal key={item.uuid} delayMs={idx * 80}>
                    <Link href={`/alliance/${item.uuid}`} className="landing-apt-card">
                      <div className="landing-apt-card__media">
                        <img
                          src={cover}
                          alt={item.title}
                          className="landing-apt-card__img"
                          loading="lazy"
                        />
                        <span
                          className={`landing-apt-card__tag ${
                            item.intent === 'SALE'
                              ? 'landing-apt-card__tag--sale'
                              : 'landing-apt-card__tag--rent'
                          }`}
                        >
                          {item.intent === 'SHORTLET'
                            ? 'Shortlet'
                            : item.intent === 'SALE'
                              ? 'For Sale'
                              : 'For Rent'}
                        </span>
                      </div>

                      <div className="landing-apt-card__body">
                        <div className="landing-apt-card__price-row">
                          <span className="landing-apt-card__price">
                            {formatPrice(item.price, item.currency)}
                            {item.intent === 'RENT' && (
                              <span className="landing-apt-card__period"> / yr</span>
                            )}
                            {item.intent === 'SHORTLET' && (
                              <span className="landing-apt-card__period"> / night</span>
                            )}
                          </span>
                          <span className="landing-apt-card__arrow" aria-hidden="true">
                            <ArrowUpRight size={15} />
                          </span>
                        </div>

                        <h3 className="landing-apt-card__title">{item.title}</h3>

                        <p className="landing-apt-card__loc">
                          <MapPin size={13} />
                          <span>{location}</span>
                        </p>

                        <div className="landing-apt-card__meta">
                          {item.bedrooms != null && (
                            <span>
                              <BedDouble size={14} /> {item.bedrooms} Beds
                            </span>
                          )}
                          {item.bathrooms != null && (
                            <span>
                              <Bath size={14} /> {item.bathrooms} Baths
                            </span>
                          )}
                          <span className="landing-apt-card__verified">
                            <ShieldCheck size={14} /> Verified PM
                          </span>
                        </div>
                      </div>
                    </Link>
                  </Reveal>
                )
              })
            : FALLBACK_CARDS.map((card, idx) => (
                <Reveal key={card.id} delayMs={idx * 80}>
                  <Link href={card.href} className="landing-apt-card">
                    <div className="landing-apt-card__media">
                      <img
                        src={card.image}
                        alt={card.title}
                        className="landing-apt-card__img"
                        loading="lazy"
                      />
                      <span className="landing-apt-card__tag landing-apt-card__tag--rent">
                        For Rent
                      </span>
                    </div>

                    <div className="landing-apt-card__body">
                      <div className="landing-apt-card__price-row">
                        <span className="landing-apt-card__price">{card.priceLabel}</span>
                        <span className="landing-apt-card__arrow" aria-hidden="true">
                          <ArrowUpRight size={15} />
                        </span>
                      </div>

                      <h3 className="landing-apt-card__title">{card.title}</h3>

                      <p className="landing-apt-card__loc">
                        <MapPin size={13} />
                        <span>{card.location}</span>
                      </p>

                      <div className="landing-apt-card__meta">
                        <span>
                          <BedDouble size={14} /> {card.beds} Beds
                        </span>
                        <span>
                          <Bath size={14} /> {card.baths} Baths
                        </span>
                        <span className="landing-apt-card__verified">
                          <ShieldCheck size={14} /> Verified PM
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              ))}
        </div>
      </div>
    </section>
  )
}
