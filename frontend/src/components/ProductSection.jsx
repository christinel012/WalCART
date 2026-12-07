
import { useState } from 'react';

const products = [
  {
    id: 1,
    brand: 'Keurig',
    name: 'Keurig K-Express Coffee Maker',
    price: 59.00,
    image: '/images/keurig.png',
  },
  {
    id: 2,
    brand: 'LEGO',
    name: 'LEGO Creative Building Set',
    price: 24.99,
    image: '/images/lego.png',
  },
  {
    id: 3,
    brand: 'Tree Hut',
    name: 'Shea Sugar Body Scrub',
    price: 8.98,
    image: '/images/tree-hut.png',
  },
  {
    id: 4,
    brand: 'Optimum Nutrition',
    name: 'Gold Standard Whey Protein',
    price: 34.98,
    image: '/images/protein.png',
  },
  {
    id: 5,
    brand: 'Method',
    name: 'Method Body Wash',
    price: 7.98,
    image: '/images/method.png',
  },
  {
    id: 6,
    brand: 'OLLY',
    name: 'Daily Wellness Gummies',
    price: 13.98,
    image: '/images/olly.png',
  },
];

export default function ProductSection() {
  const [favorites, setFavorites] = useState([]);

  function toggleFavorite(productId) {
    setFavorites((previous) =>
      previous.includes(productId)
        ? previous.filter((id) => id !== productId)
        : [...previous, productId]
    );
  }

  return (
    <section className="product-section">

      <div className="product-section-heading">

        <div>
          <h2>Discover great brands</h2>
          <p>Explore new favorites you will love.</p>
        </div>

        <a
          href="https://www.walmart.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="view-all-link"
        >
          View all
        </a>

      </div>

      <div className="product-grid">

        {products.map((product) => {
          const isFavorite = favorites.includes(
            product.id
          );

          return (
            <article
              className="product-card"
              key={product.id}
            >

              <div className="product-image-wrapper">

                <button
                  type="button"
                  className={`favorite-button ${
                    isFavorite ? 'favorited' : ''
                  }`}
                  onClick={() =>
                    toggleFavorite(product.id)
                  }
                  aria-label={
                    isFavorite
                      ? `Remove ${product.name} from favorites`
                      : `Save ${product.name} to favorites`
                  }
                  aria-pressed={isFavorite}
                >
                  {isFavorite ? '♥' : '♡'}
                </button>

                <img
                  src={product.image}
                  alt={product.name}
                  className="product-image"
                  loading="lazy"
                />

              </div>

              <div className="product-information">

                <span className="product-price">
                  ${product.price.toFixed(2)}
                </span>

                <span className="product-brand">
                  {product.brand}
                </span>

                <a
                  className="product-name"
                  href={`https://www.walmart.com/search?q=${encodeURIComponent(
                    product.name
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {product.name}
                </a>

                <span className="product-delivery">
                  Pickup or delivery
                </span>

                <a
                  className="product-shop-button"
                  href={`https://www.walmart.com/search?q=${encodeURIComponent(
                    product.name
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Shop now
                </a>

              </div>

            </article>
          );
        })}

      </div>

    </section>
  );
}
