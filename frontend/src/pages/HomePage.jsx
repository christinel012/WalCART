
import WalmartHeader from '../components/WalmartHeader';
import PromoCarousel from '../components/PromoCarousel';
import WalcartBanner from '../components/WalcartBanner';
import ProductSection from '../components/ProductSection';

export default function HomePage({ onGiftClick }) {
  return (
    <div className="walmart-homepage">

      {/* Walmart navigation and search bar */}
      <WalmartHeader
        onHome={() => window.scrollTo({
          top: 0,
          behavior: 'smooth',
        })}
        onGiftClick={onGiftClick}
      />

      <main className="homepage-content">

        {/* Walmart promotional carousel */}
        <PromoCarousel />

        {/* Independent WalCART AI Gift Concierge banner */}
        <WalcartBanner
          onGiftClick={onGiftClick}
        />

        {/* Discover great brands */}
        <ProductSection />

      </main>

    </div>
  );
}
