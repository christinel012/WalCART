
const benefits = [
  {
    id: 'personalized',
    title: 'Personalized',
    subtitle: 'Picks',
  },
  {
    id: 'trending',
    title: 'Trending',
    subtitle: '& Popular',
  },
  {
    id: 'budget',
    title: 'Fits',
    subtitle: 'Your Budget',
  },
];

function Spark({ size = 48 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <rect
          key={angle}
          x="21"
          y="2"
          width="6"
          height="15"
          rx="3"
          fill="#ffc220"
          transform={`rotate(${angle} 24 24)`}
        />
      ))}
    </svg>
  );
}

function BenefitIcon({ type }) {
  if (type === 'personalized') {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        stroke="#0053e2"
        strokeWidth="2.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="24" cy="13" r="9" />
        <path d="M6 44v-4a18 18 0 0 1 36 0v4" />
      </svg>
    );
  }

  if (type === 'trending') {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#ffc220"
          d="M25 2C29 17 40 18 40 31
          A16 16 0 0 1 8 31
          C8 21 15 17 17 9
          C19 15 22 18 23 21
          C27 15 28 9 25 2Z"
        />
        <path
          fill="#fff3b0"
          d="M24 25C29 31 31 34 31 38
          A7 7 0 0 1 17 38
          C17 33 21 30 24 25Z"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="#0053e2"
      strokeWidth="2.8"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 26 26 4h17v17L21 43Z" />
      <circle cx="34" cy="13" r="3" />
    </svg>
  );
}

export default function WalcartBanner({
  onGiftClick,
}) {
  return (
    <section
      className="walcart-banner"
      aria-labelledby="walcart-headline"
    >
      {/* Decorative golden ribbon */}
      <img
        className="banner-ribbon"
        src="/images/golden-ribbon.png"
        alt=""
      />

      {/* Left: Brand and gift illustration */}
      <div className="walcart-banner-left">

        <div className="walcart-brand">
          <Spark size={54} />

          <div className="walcart-brand-text">
            <div className="walcart-brand-name">
              WalCART
            </div>

            <div className="walcart-brand-subtitle">
              AI Gift Concierge
              <span className="brand-twinkle"> ✦</span>
            </div>

            <div className="brand-underline" />
          </div>
        </div>

        <img
          className="walcart-gift-image"
          src="/images/walcart-gift-box.png"
          alt="A glowing blue gift box with a golden ribbon"
        />

      </div>

      {/* Center: Headline and key benefits */}
      <div className="walcart-banner-center">

        <h1 id="walcart-headline">
          Stuck on a{' '}
          <span className="gift-highlight">
            gift idea?
          </span>
        </h1>

        <p className="walcart-tagline">
          Find the perfect gift for anyone, in minutes.
        </p>

        <div className="walcart-benefits">

          {benefits.map((benefit) => (
            <div
              className="walcart-benefit"
              key={benefit.id}
            >
              <div className="benefit-icon">
                <BenefitIcon type={benefit.id} />
              </div>

              <strong>
                {benefit.title}
                <br />
                {benefit.subtitle}
              </strong>
            </div>
          ))}

        </div>
      </div>

      {/* Right: Interactive call-to-action */}
      <div className="walcart-banner-right">

        <div
          className="cta-sparkles"
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </div>

        <button
          type="button"
          className="walcart-cta"
          onClick={onGiftClick}
        >
          <span>Find the Perfect</span>
          <span>Gift Now →</span>
        </button>

        <img
          className="cta-blue-bow"
          src="/images/blue-bow.png"
          alt=""
        />

      </div>
    </section>
  );
}
