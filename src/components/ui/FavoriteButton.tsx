import { useState } from 'react';
import { Heart } from 'lucide-react';
import toast from 'react-hot-toast';

interface Props {
  toolId: string;
}

export function FavoriteButton({ toolId }: Props) {
  const [isFavorite, setIsFavorite] = useState(() => {
    try {
      const favorites = JSON.parse(localStorage.getItem('lumea_favorites') || '[]');
      return favorites.includes(toolId);
    } catch {
      return false;
    }
  });

  const toggleFavorite = () => {
    try {
      let favorites = JSON.parse(localStorage.getItem('lumea_favorites') || '[]');
      if (favorites.includes(toolId)) {
        favorites = favorites.filter((id: string) => id !== toolId);
        setIsFavorite(false);
        toast('Removed from favorites', { icon: '💔' });
      } else {
        favorites.push(toolId);
        setIsFavorite(true);
        toast('Added to favorites', { icon: '❤️' });
      }
      localStorage.setItem('lumea_favorites', JSON.stringify(favorites));

      window.dispatchEvent(new Event('lumea:favorites-updated'));
    } catch (err) {
      console.error('Failed to save favorite:', err);
    }
  };

  const label = isFavorite ? 'Remove from favorites' : 'Add to favorites';

  return (
    <button
      type="button"
      onClick={toggleFavorite}
      aria-pressed={isFavorite}
      aria-label={label}
      title={label}
      className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors duration-200 ease-m3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary cursor-pointer ${
        isFavorite
          ? 'bg-m3-error-container text-m3-on-error-container hover:brightness-96 dark:hover:brightness-110'
          : 'bg-m3-surface-container text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface'
      }`}
    >
      <Heart
        size={20}
        className={`transition-colors ${isFavorite ? 'fill-current' : 'fill-transparent'}`}
      />
    </button>
  );
}
