import { useEffect, useState, useRef } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

interface InstallPwaButtonProps {
  className?: string;
  variant?: 'compact' | 'default';
}

export function InstallPwaButton({ className, variant = 'compact' }: InstallPwaButtonProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const promptReceivedRef = useRef(false);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone) return;

    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      promptReceivedRef.current = true;
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setIsInstallable(false);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', handleAppInstalled);

    // Fallback: show button for PWA-capable browsers that don't fire
    // beforeinstallprompt (Firefox, Safari, etc.)
    const timeout = setTimeout(() => {
      if (!promptReceivedRef.current && 'serviceWorker' in navigator) {
        setIsInstallable(true);
      }
    }, 5000);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      clearTimeout(timeout);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      setIsInstallable(false);
    } else {
      toast(
        'Open browser menu → "Install Lumea App" or "Add to Home Screen"',
        { icon: 'ℹ️', duration: 5000 }
      );
    }
  };

  if (!isInstallable) return null;

  if (variant === 'compact') {
    return (
      <button
        onClick={handleInstallClick}
        className={className || "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/80 font-medium text-xs transition-colors cursor-pointer"}
        title="Install Lumea App"
      >
        <Download size={13} />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleInstallClick}
      className={className || "inline-flex items-center gap-2 px-4 py-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-medium text-xs transition-all hover:bg-zinc-800 dark:hover:bg-white cursor-pointer"}
      title="Install Lumea App"
    >
      <Download size={14} />
      <span>Install App</span>
    </button>
  );
}
