import { withErrorBoundary } from '../ui/withErrorBoundary';
import { ExternalLink, ShieldCheck, Zap, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';

interface Props {
  lang?: string;
}

function ExcelToPdf({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const externalLink = 'https://www.ilovepdf.com/excel_to_pdf';

  const features = [
    t('ui.feature_excel_sheets'),
    t('ui.feature_excel_vector'),
    t('ui.feature_ssl_security'),
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Main Action Card */}
        <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 sm:p-8 text-center flex flex-col items-center justify-center space-y-5 relative overflow-hidden">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-m3-primary-container text-m3-on-primary-container rounded-2xl flex items-center justify-center shadow-xs">
            <FileSpreadsheet size={34} className="sm:w-10 sm:h-10" />
          </div>

          <div className="space-y-2 max-w-sm">
            <h3 className="text-xl sm:text-2xl font-bold font-outfit text-m3-on-surface tracking-tight">
              {t('tool.excel-to-pdf.title')}
            </h3>
            <p className="text-m3-on-surface-variant text-xs sm:text-sm leading-relaxed">
              {t('ui.high_fidelity_desc')}
            </p>
          </div>

          <div className="w-full max-w-sm space-y-3 pt-2">
            <a
              href={externalLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t('ui.open_external_tool')} (iLovePDF)`}
              className="tool-button-primary w-full min-h-[46px] py-3 px-6 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
            >
              <span>{t('ui.open_external_tool')}</span>
              <ExternalLink size={16} aria-hidden="true" />
            </a>

            <p className="text-xs font-semibold text-m3-on-surface-variant/85 tracking-wide">
              {t('ui.powered_by')}
            </p>
          </div>
        </div>

        {/* Info, Transparency & Feature Highlights Card */}
        <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 sm:p-8 space-y-6 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex gap-3.5">
              <div className="w-9 h-9 sm:w-10 sm:h-10 bg-m3-primary-container text-m3-on-primary-container rounded-xl flex items-center justify-center shrink-0">
                <Zap size={19} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-m3-on-surface text-sm sm:text-base font-outfit">
                  {t('ui.why_external')}
                </h4>
                <p className="text-m3-on-surface-variant text-xs sm:text-sm leading-relaxed">
                  {t('ui.excel_to_pdf_why_desc')}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-m3-outline-variant/30 flex gap-3.5">
              <div className="w-9 h-9 sm:w-10 sm:h-10 bg-m3-tertiary-container text-m3-on-tertiary-container rounded-xl flex items-center justify-center shrink-0">
                <ShieldCheck size={19} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-m3-on-surface text-sm sm:text-base font-outfit">
                  {t('ui.privacy_shield')}
                </h4>
                <p className="text-m3-on-surface-variant text-xs sm:text-sm leading-relaxed">
                  {t('ui.excel_to_pdf_privacy_desc')}
                </p>
              </div>
            </div>
          </div>

          {/* Key Features List */}
          <div className="pt-4 border-t border-m3-outline-variant/30 space-y-2.5">
            <h5 className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant">
              {t('ui.features_highlight')}
            </h5>
            <ul className="space-y-2 text-xs sm:text-sm text-m3-on-surface">
              {features.map((feature, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-m3-primary shrink-0" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(ExcelToPdf);
