
import { useState } from 'react';
import HomePage from './pages/HomePage';
import './App.css';

export default function App() {
  const [currentPage, setCurrentPage] = useState('home');

  function navigateTo(page) {
    setCurrentPage(page);

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  return (
    <>
      {currentPage === 'home' && (
        <HomePage
          onGiftClick={() => navigateTo('concierge')}
        />
      )}

      {currentPage === 'concierge' && (
        <main className="concierge-placeholder">

          <button
            className="back-home-button"
            onClick={() => navigateTo('home')}
          >
            ← Back to Walmart
          </button>

          <h1>WalCART AI Gift Concierge</h1>

          <p>
            Let's find the perfect gift for someone
            special.
          </p>

        </main>
      )}
    </>
  );
}
