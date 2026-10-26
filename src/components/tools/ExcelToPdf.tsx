import { withErrorBoundary } from '../ui/withErrorBoundary';
import { ExternalLink, ShieldCheck, Zap, ArrowRight, Database } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';

interface Props {
  lang?: string;
}

function ExcelToPdf({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const externalLink = "https://www.ilovepdf.com/excel_to_pdf";

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Main Card: The Redirector */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center flex flex-col items-center justify-center space-y-6 shadow-sm relative overflow-hidden">
          <div className="w-20 h-20 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl flex items-center justify-center border border-zinc-200/80 dark:border-zinc-700">
            <Database size={36} className="text-zinc-700 dark:text-zinc-300" />
          </div>
          
          <div className="space-y-2">
            <h3 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 font-outfit tracking-tight">
              {t('tool.excel-to-pdf.title')}
            </h3>
            <p className="text-zinc-600 dark:text-zinc-400 text-sm max-w-sm mx-auto leading-relaxed">
              {t('ui.high_fidelity_desc')}
            </p>
          </div>

          <a 
            href={externalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            <span>{t('ui.open_external_tool')}</span>
            <ExternalLink size={16} />
          </a>

          <p className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest">
            {t('ui.powered_by')}
          </p>
        </div>

        {/* Info & Benefits Area */}
        <div className="space-y-6 flex flex-col justify-center">
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-6">
            <div className="flex gap-4">
              <div className="w-10 h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-50 rounded-lg flex items-center justify-center shrink-0 shadow-2xs">
                <Zap size={20} className="text-amber-500" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-50 text-base">{t('ui.why_external')}</h4>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
                   {t('ui.excel_to_pdf_why_desc')}
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 flex gap-4">
              <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 rounded-lg flex items-center justify-center shrink-0 shadow-2xs">
                <ShieldCheck size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-emerald-800 dark:text-emerald-300 text-base">{t('ui.privacy_shield')}</h4>
                <p className="text-emerald-700/90 dark:text-emerald-400/90 text-sm leading-relaxed">
                  {t('ui.excel_to_pdf_privacy_desc')}
                </p>
              </div>
            </div>
          </div>

          <a 
            href={externalLink} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="block p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-900 text-white dark:bg-zinc-950 dark:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h5 className="text-[10px] font-black uppercase tracking-widest text-zinc-400">{t('ui.ready_to_convert')}</h5>
                <p className="text-base font-bold">{t('ui.start_high_quality')}</p>
              </div>
              <div className="w-8 h-8 rounded-md bg-white/10 flex items-center justify-center group-hover:translate-x-1 transition-transform">
                <ArrowRight size={16} />
              </div>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(ExcelToPdf);
