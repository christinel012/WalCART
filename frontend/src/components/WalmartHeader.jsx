
import { useState } from 'react';

const categories = [
  { icon: '', name: 'Departments', dropdown: true },
  { icon: '', name: 'Services', dropdown: true },
  { icon: '🔴', name: 'Rollbacks & More' },
  { icon: '💊', name: 'Pharmacy' },
  { icon: '🎄', name: 'Holiday Shop' },
  { icon: '⚡', name: 'Get it Fast' },
  { icon: '🎁', name: 'Gifting' },
  { icon: '🧸', name: 'Toys' },
  { icon: '🌟', name: 'New Arrivals' },
  { icon: '↗', name: 'Trending' },
  { icon: '🍴', name: 'Meals Made Easy' },
  { icon: '✳', name: 'Only at Walmart' },
  { icon: '💳', name: 'Credit Card' },
  { icon: 'W+', name: 'Walmart+' },
];

function WalmartSpark() {
  return (
    <svg
      width="40"
      height="40"
      viewBox="0 0 48 48"
      aria-label="Walmart"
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

export default function WalmartHeader({
  onHome,
  onGiftClick
}) {
  const [search, setSearch] = useState('');

  function handleSearch(event) {
    event.preventDefault();

    if (search.trim()) {
      window.open(
        `https://www.walmart.com/search?q=${encodeURIComponent(search.trim())}`,
        '_blank',
        'noopener,noreferrer'
      );
    }
  }

  return (
    <header className="walmart-header">

      <div className="header-main">

        <button
          className="walmart-logo"
          onClick={onHome}
          aria-label="Walmart homepage"
        >
          <WalmartSpark />
        </button>

        <div className="delivery-location">
          <span className="delivery-icon">📦</span>

          <div className="delivery-text">
            <strong>How do you want your items?</strong>
            <small>
              Emeryville, 94608 · Richmond Store
            </small>
          </div>

          <span>⌄</span>
        </div>

        <form
          className="walmart-search"
          onSubmit={handleSearch}
        >
          <input
            type="search"
            placeholder="Search everything at Walmart online and in store"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            aria-label="Search Walmart"
          />

          <button
            type="submit"
            className="search-button"
            aria-label="Search"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="6" />
              <path d="m15 15 5 5" />
            </svg>
          </button>
        </form>

        <div className="header-language">
          🇺🇸 EN
        </div>

        <a
          className="header-action"
          href="https://www.walmart.com/lists"
        >
          <span className="action-icon">♡</span>
          <div>
            <small>Reorder</small>
            <strong>My Items</strong>
          </div>
        </a>

        <a
          className="header-action"
          href="https://www.walmart.com/account/login"
        >
          <span className="action-icon">♙</span>
          <div>
            <small>Sign In</small>
            <strong>Account</strong>
          </div>
        </a>

        <a
          className="header-cart"
          href="https://www.walmart.com/cart"
        >
          <span className="cart-icon">🛒</span>
          <span>$0.00</span>
        </a>

      </div>

      <nav
        className="header-categories"
        aria-label="Shopping categories"
      >
        {categories.map((category) =>
          category.name === 'Gifting' ? (
            <button
              key={category.name}
              className="category-button"
              onClick={onGiftClick}
            >
              <span>{category.icon}</span>
              {category.name}
            </button>
          ) : (
            <a
              key={category.name}
              className="category-button"
              href={`https://www.walmart.com/search?q=${encodeURIComponent(category.name)}`}
            >
              {category.icon && (
                <span>{category.icon}</span>
              )}

              {category.name}

              {category.dropdown && <span>⌄</span>}
            </a>
          )
        )}
      </nav>

    </header>
  );
}
