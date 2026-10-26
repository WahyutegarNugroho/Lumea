import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import { QrCode, Download, Palette, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

function QrGenerator({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [text, setText] = useState('https://lumea.app');
  const [color, setColor] = useState('#000000');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [qrUrl, setQrUrl] = useState('');

  const generateQr = useCallback(async (): Promise<string | null> => {
    try {
      return await QRCode.toDataURL(text, {
        width: 1000,
        margin: 2,
        color: {
          dark: color,
          light: bgColor
        }
      });
    } catch (err) {
      console.error(err);
      toast.error(t('ui.error_conversion_failed') || 'Failed to generate QR code');
      return null;
    }
  }, [text, color, bgColor, t]);

  useEffect(() => {
    let cancelled = false;
    generateQr().then((url) => {
      if (!cancelled && url) setQrUrl(url);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [text, color, bgColor, generateQr]);

  const handleDownload = () => {
    if (!qrUrl) return;
    download(qrUrl, `qr-${Date.now()}.png`);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <div className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="qr-content" className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              {t('tool.qr-generator.title')}
            </label>
            <textarea 
              id="qr-content"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('ui.enter_url_text')}
              className="w-full min-h-[120px] p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-900 dark:text-zinc-100 font-mono text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="qr-color" className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                {t('ui.settings')}
              </label>
              <div className="flex items-center gap-3 p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                <input 
                  id="qr-color"
                  type="color" 
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="QR foreground color"
                  className="w-9 h-9 rounded-md border border-zinc-200 dark:border-zinc-700 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">{color.toUpperCase()}</span>
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="qr-bg-color" className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                {t('ui.qr_bg_color')}
              </label>
              <div className="flex items-center gap-3 p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                <input 
                  id="qr-bg-color"
                  type="color" 
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  aria-label="QR background color"
                  className="w-9 h-9 rounded-md border border-zinc-200 dark:border-zinc-700 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200">{bgColor.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button 
              type="button"
              onClick={handleDownload}
              className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              <Download size={18} />
              {t('ui.download')} PNG
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div className="flex flex-col items-center gap-6">
            <div className="bg-white dark:bg-zinc-900 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs">
              {qrUrl ? (
                <img src={qrUrl} alt="Generated QR Code" className="w-64 h-64 md:w-72 md:h-72 object-contain" />
              ) : (
                <div className="w-64 h-64 md:w-72 md:h-72 flex items-center justify-center text-zinc-400 dark:text-zinc-600">
                  <QrCode size={64} className="animate-pulse" />
                </div>
              )}
            </div>
            
            <div className="flex flex-wrap justify-center gap-3">
              <div className="px-3.5 py-1.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-700">
                <Palette size={14} />
                {t('ui.customizable')}
              </div>
              <div className="px-3.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-800/40">
                <ShieldCheck size={14} />
                {t('ui.high_res')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(QrGenerator);
