
import { useState, useEffect } from 'react';

const promotions = [
  {
    id: 1,
    subtitle: 'Newness only at Walmart',
    title: 'Scoop winter collection',
    cta: 'Shop now',
    image: '/images/scoop-winter.png',
    background: '#dce1df',
    color: '#111111',
    link: 'https://www.walmart.com/search?q=scoop+winter',
  },
  {
    id: 2,
    subtitle: 'Just $120/year!',
    title: 'Get Walmart+ with Sam’s Club Plus',
    cta: 'Join now',
    image: '/images/walmart-plus.png',
    background: '#0053e2',
    color: '#ffffff',
    link: 'https://www.walmart.com/plus',
    featured: true,
  },
  {
    id: 3,
    subtitle: 'The merriest house',
    title: 'Spectacular outdoor decor',
    cta: 'Shop now',
    image: '/images/holiday-decor.png',
    background: '#eee0d0',
    color: '#111111',
    link: 'https://www.walmart.com/search?q=christmas+outdoor+decor',
  },
  {
    id: 4,
    subtitle: 'There’s only Campbell’s®',
    title: 'Holidays handled',
    cta: 'Shop now',
    image: '/images/campbells.png',
    background: '#fbe6d2',
    color: '#111111',
    link: 'https://www.walmart.com/search?q=campbells+soup',
  },
  {
    id: 5,
    subtitle: 'Make every moment special',
    title: 'Gifts they’ll love',
    cta: 'Shop now',
    image: '/images/holiday-gifts.png',
    background: '#dceaff',
    color: '#041e42',
    link: 'https://www.walmart.com/search?q=holiday+gifts',
  },
  {
    id: 6,
    subtitle: 'Find your next favorite',
    title: 'Holiday toys for everyone',
    cta: 'Shop now',
    image: '/images/holiday-toys.png',
    background: '#fff0c4',
    color: '#041e42',
    link: 'https://www.walmart.com/search?q=holiday+toys',
  },
];

export default function PromoCarousel() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const total = promotions.length;

  function nextSlide() {
    setCurrentIndex((previous) =>
      (previous + 1) % total
    );
  }

  function previousSlide() {
    setCurrentIndex((previous) =>
      (previous - 1 + total) % total
    );
  }

  useEffect(() => {
    if (isPaused) return;

    const timer = setInterval(() => {
      setCurrentIndex((previous) =>
        (previous + 1) % total
      );
    }, 6500);

    return () => clearInterval(timer);
  }, [isPaused, total]);

  const visiblePromotions = Array.from(
    { length: 4 },
    (_, index) =>
      promotions[(currentIndex + index) % total]
  );

  return (
    <section
      className="promo-carousel"
      aria-label="Walmart promotions"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <button
        className="carousel-arrow carousel-prev"
        onClick={previousSlide}
        aria-label="Previous promotion"
      >
        ‹
      </button>

      <div className="promo-track">
        {visiblePromotions.map((promo) => (
          <article
            key={promo.id}
            className="promo-card"
            style={{
              backgroundColor: promo.background,
              backgroundImage: `url("${promo.image}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
              color: promo.color,
            }}
          >
            <div className="promo-content">
              <p className="promo-subtitle">
                {promo.subtitle}
              </p>

              <h2 className="promo-title">
                {promo.title}
              </h2>

              <a
                href={promo.link}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  promo.featured
                    ? 'promo-cta featured-cta'
                    : 'promo-cta'
                }
              >
                {promo.cta}
              </a>
            </div>
          </article>
        ))}
      </div>

      <button
        className="carousel-arrow carousel-next"
        onClick={nextSlide}
        aria-label="Next promotion"
      >
        ›
      </button>

      <div className="carousel-dots">
        {promotions.map((promo, index) => (
          <button
            key={promo.id}
            className={
              index === currentIndex
                ? 'carousel-dot active'
                : 'carousel-dot'
            }
            onClick={() => setCurrentIndex(index)}
            aria-label={`Show promotion ${index + 1}`}
            aria-pressed={index === currentIndex}
          />
        ))}
      </div>
    </section>
  );
}
