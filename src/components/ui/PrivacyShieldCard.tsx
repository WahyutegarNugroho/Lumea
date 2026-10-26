import { ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface PrivacyShieldCardProps {
  t: (key: string) => string;
  descKey: string;
  decorIcon: LucideIcon;
  titleKey?: string;
  badgeKey?: string;
}

export function PrivacyShieldCard({
  t,
  descKey,
  decorIcon: DecorIcon,
  titleKey = 'ui.privacy_card_title',
  badgeKey = 'ui.local_processing_badge',
}: PrivacyShieldCardProps) {
  return (
    <div className="bg-zinc-900 dark:bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-white relative overflow-hidden shadow-xs">
      <div className="relative z-10 space-y-3">
        <div className="flex items-center gap-2 text-zinc-400">
          <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400/90">{t(badgeKey)}</span>
        </div>
        <h4 className="text-lg font-bold font-outfit text-white">{t(titleKey)}</h4>
        <p className="text-zinc-300 text-sm leading-relaxed">{t(descKey)}</p>
      </div>
      <DecorIcon className="absolute -bottom-6 -right-6 w-32 h-32 text-white/5 -rotate-12 pointer-events-none" />
    </div>
  );
}
