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
      
      // Dispatch an event so index.astro can update immediately if needed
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
      className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
        isFavorite
          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-950/60'
          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/40 hover:bg-rose-50/50 dark:hover:bg-rose-950/20'
      }`}
    >
      <Heart
        size={20}
        className={`transition-colors ${isFavorite ? 'fill-rose-600 dark:fill-rose-400' : 'fill-transparent'}`}
      />
    </button>
  );
}
