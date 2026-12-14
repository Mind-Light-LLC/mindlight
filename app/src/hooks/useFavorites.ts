import { useState, useEffect } from 'react';

export const useFavorites = (initialFavorites = []) => {
  // Initialize state from local storage or default
  const [favorites, setFavorites] = useState(() => {
    if (typeof window === 'undefined') return initialFavorites;
    try {
      const stored = localStorage.getItem('favorites');
      return stored ? JSON.parse(stored) : initialFavorites;
    } catch (error) {
      console.error('Error reading favorites from localStorage:', error);
      return initialFavorites;
    }
  });

  // Sync with local storage whenever favorites change
  useEffect(() => {
    try {
      localStorage.setItem('favorites', JSON.stringify(favorites));
      // Dispatch event for other components to listen
      window.dispatchEvent(new Event('favoritesUpdated'));
    } catch (error) {
      console.error('Error writing favorites to localStorage:', error);
    }
  }, [favorites]);

  const isFavorite = (id) => favorites.includes(id);

  const toggleFavorite = (id) => {
    setFavorites((prev) => {
      if (prev.includes(id)) {
        return prev.filter((favId) => favId !== id);
      } else {
        return [...prev, id];
      }
    });
  };

  return { favorites, isFavorite, toggleFavorite };
};
