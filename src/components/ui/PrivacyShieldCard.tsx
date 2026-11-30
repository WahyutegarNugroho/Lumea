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
    <div className="bg-m3-surface-container rounded-[28px] p-6 sm:p-7 text-m3-on-surface relative overflow-hidden">
      <div className="relative z-10 space-y-2.5">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container">
          <ShieldCheck size={15} className="shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider">{t(badgeKey)}</span>
        </div>
        <h4 className="text-lg font-bold font-outfit text-m3-on-surface">{t(titleKey)}</h4>
        <p className="text-m3-on-surface-variant text-sm leading-relaxed">{t(descKey)}</p>
      </div>
      <DecorIcon className="absolute -bottom-6 -right-6 w-28 h-28 text-m3-primary/10 -rotate-12 pointer-events-none" />
    </div>
  );
}
