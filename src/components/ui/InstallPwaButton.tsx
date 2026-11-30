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
        'Open browser menu -> "Install Lumea App" or "Add to Home Screen"',
        { icon: 'ℹ️', duration: 5000 }
      );
    }
  };

  if (!isInstallable) return null;

  if (variant === 'compact') {
    return (
      <button
        onClick={handleInstallClick}
        className={
          className ||
          'inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-95 dark:hover:brightness-110 font-semibold text-xs transition-all duration-200 ease-m3 cursor-pointer'
        }
        title="Install Lumea App"
      >
        <Download size={14} />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleInstallClick}
      className={
        className ||
        'inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] bg-m3-primary text-m3-on-primary hover:opacity-92 rounded-full font-semibold text-xs transition-all duration-200 ease-m3 cursor-pointer'
      }
      title="Install Lumea App"
    >
      <Download size={15} />
      <span>Install App</span>
    </button>
  );
}
