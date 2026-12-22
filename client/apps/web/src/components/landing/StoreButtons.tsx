import React from 'react'

interface StoreButtonsProps {
  centered?: boolean
}

/**
 * Labeled App Store & Google Play download buttons in clean big-tech style
 * so users immediately recognize both platforms without guessing raw icons.
 */
export function StoreButtons({ centered = false }: StoreButtonsProps) {
  return (
    <div className={`landing-stores ${centered ? 'landing-stores--centered' : ''}`}>
      <a
        href="https://apps.apple.com/us/app/upwardpay/id6807898152"
        target="_blank"
        rel="noopener noreferrer"
        className="landing-store-btn"
        aria-label="Download Upward Pay on the App Store"
      >
        <img
          src="/assets/appstore.png"
          alt=""
          aria-hidden="true"
          className="landing-store-btn__icon"
        />
        <span className="landing-store-btn__text">
          <span className="landing-store-btn__sub">Download on the</span>
          <strong className="landing-store-btn__name">App Store</strong>
        </span>
      </a>

      <a
        href="https://play.google.com/store/apps/details?id=com.goodtenants.upward&hl=en"
        target="_blank"
        rel="noopener noreferrer"
        className="landing-store-btn"
        aria-label="Get Upward Pay on Google Play"
      >
        <img
          src="/assets/playstore.png"
          alt=""
          aria-hidden="true"
          className="landing-store-btn__icon"
        />
        <span className="landing-store-btn__text">
          <span className="landing-store-btn__sub">Get it on</span>
          <strong className="landing-store-btn__name">Google Play</strong>
        </span>
      </a>
    </div>
  )
}
