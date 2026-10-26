import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState } from 'react';
import { Copy, ShieldCheck, Zap, Check, RefreshCw } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';

interface Props {
  lang?: string;
}

const LANGUAGES: Array<{ id: string; name: string }> = [
  { id: 'babel', name: 'ui.lang_js_json' },
  { id: 'html', name: 'ui.lang_html' },
  { id: 'css', name: 'ui.lang_css' },
];

function CodeFormatter({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();
  const [code, setCode] = useState('');
  const [selectedLang, setSelectedLang] = useState('babel');
  const [isProcessing, setIsProcessing] = useState(false);

  const formatCode = async () => {
    if (!code.trim()) return;
    setIsProcessing(true);

    try {
      const [{ format }, { default: parserBabel }, { default: parserHtml }, { default: parserPostcss }] = await Promise.all([
        import('prettier/standalone'),
        import('prettier/parser-babel'),
        import('prettier/parser-html'),
        import('prettier/parser-postcss'),
      ]);
      const formatted = await format(code, {
        parser: selectedLang,
        plugins: [parserBabel, parserHtml, parserPostcss],
        semi: true,
        singleQuote: true,
        tabWidth: 2,
      });
      setCode(formatted);
    } catch (error) {
      console.error(error);
      toast(t('ui.error_format_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = () => {
    copy(code);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Editor Area */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-zinc-900 dark:bg-zinc-950 rounded-xl p-5 shadow-xs relative overflow-hidden flex flex-col border border-zinc-800 min-h-[560px]">
            <div className="flex items-center justify-between mb-4 relative z-10 pb-3 border-b border-zinc-800">
              <span className="text-xs font-mono font-medium text-zinc-400 uppercase tracking-wider">
                Input / Output
              </span>
              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={copyToClipboard}
                  disabled={!code.trim()}
                  className="px-3.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-md transition-colors flex items-center gap-1.5 font-medium text-xs disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-100"
                >
                  {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  <span>{copied ? t('ui.copied') : t('ui.copy')}</span>
                </button>
              </div>
            </div>

            <textarea 
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('ui.paste_messy_code')}
              aria-label={t('ui.paste_messy_code')}
              className="flex-1 bg-transparent border-none text-zinc-200 font-mono text-sm leading-relaxed focus:outline-none resize-none placeholder:text-zinc-600 relative z-10 selection:bg-zinc-700"
            />
          </div>
        </div>

        {/* Controls Area */}
        <div className="space-y-6 flex flex-col justify-center">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm space-y-6">
            <div className="space-y-3">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider block">
                {t('ui.select_lang')}
              </label>
              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label={t('ui.select_lang')}>
                {LANGUAGES.map(l => (
                  <button 
                    type="button"
                    key={l.id}
                    role="radio"
                    aria-checked={selectedLang === l.id}
                    onClick={() => setSelectedLang(l.id)}
                    className={`w-full py-2.5 px-3.5 rounded-lg text-sm font-semibold text-left transition-all border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                      selectedLang === l.id 
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-2xs' 
                        : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                    }`}
                  >
                    {t(l.name)}
                  </button>
                ))}
              </div>
            </div>

            <button 
              type="button"
              onClick={formatCode}
              disabled={isProcessing || !code.trim()}
              className="w-full py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              {isProcessing ? <RefreshCw size={18} className="animate-spin" /> : <Zap size={18} />}
              {t('ui.beautify_code')}
            </button>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-3.5 items-start">
            <div className="p-1.5 bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-md shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-xs uppercase tracking-wider mb-1">{t('ui.privacy_shield')}</h4>
              <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                {t('ui.code_privacy_desc')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(CodeFormatter);
