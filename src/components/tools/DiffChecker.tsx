import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState } from 'react';
import { Columns2, Zap, Info } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';

interface Props {
  lang?: string;
}

interface DiffLine {
  type: 'same' | 'added' | 'removed';
  value: string;
  parts?: { type: 'same' | 'added' | 'removed'; value: string }[];
}

function DiffChecker({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const [text1, setText1] = useState('');
  const [text2, setText2] = useState('');
  const [isCompared, setIsCompared] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [diffLines, setDiffLines] = useState<DiffLine[]>([]);

  // INTERNAL LIGHTWEIGHT DIFF ENGINE (LCS Based)
  const computeDiff = (oldArr: string[], newArr: string[]) => {
    const n = oldArr.length;
    const m = newArr.length;
    const matrix = new Int32Array((n + 1) * (m + 1));
    const idx = (i: number, j: number) => i * (m + 1) + j;

    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        if (oldArr[i - 1] === newArr[j - 1]) {
          matrix[idx(i, j)] = matrix[idx(i - 1, j - 1)] + 1;
        } else {
          matrix[idx(i, j)] = Math.max(matrix[idx(i - 1, j)], matrix[idx(i, j - 1)]);
        }
      }
    }

    const result: { type: 'same' | 'added' | 'removed'; value: string }[] = [];
    let i = n, j = m;

    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && oldArr[i - 1] === newArr[j - 1]) {
        result.unshift({ type: 'same', value: oldArr[i - 1] });
        i--; j--;
      } else if (j > 0 && (i === 0 || matrix[idx(i, j - 1)] >= matrix[idx(i - 1, j)])) {
        result.unshift({ type: 'added', value: newArr[j - 1] });
        j--;
      } else if (i > 0 && (j === 0 || matrix[idx(i, j - 1)] < matrix[idx(i - 1, j)])) {
        result.unshift({ type: 'removed', value: oldArr[i - 1] });
        i--;
      }
    }
    return result;
  };

  const compareTexts = () => {
    setIsProcessing(true);
    
    setTimeout(() => {
      const lines1 = text1.split(/\r?\n/);
      const lines2 = text2.split(/\r?\n/);
      
      const changes = computeDiff(lines1, lines2);
      const processed: DiffLine[] = [];

      for (let i = 0; i < changes.length; i++) {
        const change = changes[i];
        const nextChange = changes[i + 1];

        if (change.type === 'removed' && nextChange && nextChange.type === 'added') {
          const tokens1 = change.value.split(/(\s+)/);
          const tokens2 = nextChange.value.split(/(\s+)/);
          const wordDiff = computeDiff(tokens1, tokens2);

          processed.push({
            type: 'removed',
            value: change.value,
            parts: wordDiff.filter(d => d.type !== 'added')
          });
          processed.push({
            type: 'added',
            value: nextChange.value,
            parts: wordDiff.filter(d => d.type !== 'removed')
          });
          i++;
        } else {
          processed.push({
            type: change.type,
            value: change.value
          });
        }
      }

      setDiffLines(processed);
      setIsCompared(true);
      setIsProcessing(false);
    }, 50);
  };

  const clear = () => {
    setText1('');
    setText2('');
    setIsCompared(false);
    setDiffLines([]);
  };

  return (
    <div className="space-y-8">
      {!isCompared ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <label htmlFor="orig-text" className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                {t('ui.original_text')}
              </label>
            </div>
            <textarea
              id="orig-text"
              className="w-full min-h-[480px] font-mono text-sm p-4 leading-relaxed bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:bg-white dark:focus:bg-zinc-900 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 transition-colors"
              placeholder={t('ui.paste_original')}
              value={text1}
              onChange={(e) => setText1(e.target.value)}
            />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <label htmlFor="mod-text" className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                {t('ui.changed_text')}
              </label>
            </div>
            <textarea
              id="mod-text"
              className="w-full min-h-[480px] font-mono text-sm p-4 leading-relaxed bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:bg-white dark:focus:bg-zinc-900 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 transition-colors"
              placeholder={t('ui.paste_modified')}
              value={text2}
              onChange={(e) => setText2(e.target.value)}
            />
          </div>
        </div>
      ) : (
        <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 border-b border-zinc-800 bg-zinc-900/50">
            <h3 className="text-white font-bold font-outfit text-base flex items-center gap-2.5">
              <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center border border-zinc-700">
                <Columns2 size={16} className="text-zinc-400" />
              </div>
              {t('ui.comp_result')}
            </h3>
            <div className="flex gap-2">
              <button 
                type="button"
                onClick={() => setIsCompared(false)}
                className="px-4 py-2 bg-zinc-800 text-zinc-200 hover:text-white rounded-lg text-xs font-bold border border-zinc-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
              >
                {t('ui.edit_input')}
              </button>
              <button 
                type="button"
                onClick={clear}
                className="px-4 py-2 bg-rose-950/40 text-rose-300 hover:bg-rose-900/50 rounded-lg text-xs font-bold border border-rose-900/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                {t('ui.clear')}
              </button>
            </div>
          </div>

          <div className="bg-zinc-950 p-4 font-mono text-xs leading-relaxed max-h-[70vh] overflow-y-auto custom-scrollbar">
            {diffLines.length === 0 ? (
              <div className="py-16 text-center text-zinc-400 font-bold">
                {t('ui.no_diff')}
              </div>
            ) : (
              diffLines.map((line, idx) => (
                <div 
                  key={idx} 
                  className={`flex gap-3 py-1 px-3 rounded ${
                    line.type === 'added' 
                      ? 'bg-emerald-950/30 text-emerald-300 border-l-2 border-emerald-500' 
                      : line.type === 'removed' 
                        ? 'bg-rose-950/30 text-rose-300 border-l-2 border-rose-500' 
                        : 'text-zinc-400'
                  }`}
                >
                  <span className="w-6 shrink-0 select-none font-bold text-center text-zinc-600">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                  </span>
                  <div className="flex-1 whitespace-pre-wrap break-all">
                    {line.parts ? (
                      line.parts.map((part, pIdx) => (
                        <span 
                          key={pIdx} 
                          className={part.type !== 'same' ? (part.type === 'added' ? 'bg-emerald-800/60 text-white px-1 rounded' : 'bg-rose-800/60 text-white px-1 rounded') : ''}
                        >
                          {part.value}
                        </span>
                      ))
                    ) : (
                      line.value || ' '
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Action Bar */}
      {!isCompared && (
        <div className="flex justify-center pt-4">
          <button 
            type="button"
            onClick={compareTexts}
            disabled={isProcessing}
            className={`px-8 py-3.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold text-sm flex items-center gap-2 transition-colors hover:bg-zinc-800 dark:hover:bg-white shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <Zap size={18} className="text-amber-400 dark:text-amber-500" />
            )}
            {isProcessing ? t('ui.processing') : t('ui.compare_now')}
          </button>
        </div>
      )}

      {/* Guide Area */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs flex items-start gap-4">
        <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 rounded-lg flex items-center justify-center shrink-0 border border-zinc-200 dark:border-zinc-700">
          <Info size={20} className="text-zinc-600 dark:text-zinc-400" />
        </div>
        <div className="space-y-1">
          <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">{t('ui.diff_guide_title')}</h4>
          <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
            {t('ui.diff_guide_desc')}
          </p>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(DiffChecker);
