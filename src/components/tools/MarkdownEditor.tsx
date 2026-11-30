import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import {
  Download,
  Copy,
  Check,
  Eye,
  Code,
  Columns2,
  Trash2,
  RotateCcw,
  Bold,
  Italic,
  Heading2,
  List,
  Link2,
  FileText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { analyzeText } from '../../lib/wordCounterUtils';
import {
  applyMarkdownSnippet,
  getDefaultMarkdownSample,
  type MarkdownSnippetAction,
} from '../../lib/markdownUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.md_preview_empty': 'Type Markdown on the left to see the formatted preview here.',
  'ui.md_restore_sample': 'Sample',
  'ui.md_clear': 'Clear',
  'ui.md_download_short': 'Download .md',
};

const FORMAT_ACTIONS: readonly {
  action: MarkdownSnippetAction;
  title: string;
  icon: typeof Bold;
}[] = [
  { action: 'bold', title: 'Bold (**text**)', icon: Bold },
  { action: 'italic', title: 'Italic (*text*)', icon: Italic },
  { action: 'heading', title: 'Heading (##)', icon: Heading2 },
  { action: 'list', title: 'Bullet list (*)', icon: List },
  { action: 'code', title: 'Inline code (`code`)', icon: Code },
  { action: 'link', title: 'Link ([text](url))', icon: Link2 },
];

const PREVIEW_PROSE_CLASSES = [
  'text-m3-on-surface text-sm md:text-base leading-relaxed',
  '[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:font-outfit [&_h1]:text-m3-on-surface [&_h1]:mb-3 [&_h1]:mt-1',
  '[&_h2]:text-xl [&_h2]:font-bold [&_h2]:font-outfit [&_h2]:text-m3-on-surface [&_h2]:mt-5 [&_h2]:mb-2',
  '[&_h3]:text-lg [&_h3]:font-bold [&_h3]:font-outfit [&_h3]:text-m3-on-surface [&_h3]:mt-4 [&_h3]:mb-2',
  '[&_p]:mb-3 [&_p]:text-m3-on-surface-variant',
  '[&_strong]:font-bold [&_strong]:text-m3-on-surface',
  '[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ul]:space-y-1 [&_ul]:text-m3-on-surface-variant',
  '[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_ol]:space-y-1 [&_ol]:text-m3-on-surface-variant',
  '[&_blockquote]:border-l-4 [&_blockquote]:border-m3-primary [&_blockquote]:pl-4 [&_blockquote]:py-1 [&_blockquote]:my-3 [&_blockquote]:italic [&_blockquote]:text-m3-on-surface-variant [&_blockquote]:bg-m3-surface-container/60 [&_blockquote]:rounded-r-lg',
  '[&_pre]:bg-m3-surface-container [&_pre]:border [&_pre]:border-m3-outline-variant/40 [&_pre]:p-3.5 [&_pre]:rounded-xl [&_pre]:overflow-x-auto [&_pre]:my-3 [&_pre]:text-xs',
  '[&_code]:font-mono [&_code]:text-xs [&_code]:bg-m3-surface-container [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-md [&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_a]:text-m3-primary [&_a]:underline',
  '[&_hr]:border-m3-outline-variant/40 [&_hr]:my-4',
].join(' ');

function MarkdownEditor({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const { copied, copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [markdown, setMarkdown] = useState(() => getDefaultMarkdownSample(lang));
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeTab, setActiveTab] = useState<'editor' | 'preview' | 'split'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'editor' : 'split'
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTab = !isDesktop && activeTab === 'split' ? 'editor' : activeTab;

  const { rawHtml, sanitizedHtml } = useMemo(() => {
    if (!markdown.trim()) return { rawHtml: '', sanitizedHtml: '' };
    const parsed = marked.parse(markdown, { async: false }) as string;
    return {
      rawHtml: parsed,
      sanitizedHtml: DOMPurify.sanitize(parsed),
    };
  }, [markdown]);

  const stats = useMemo(() => analyzeText(markdown), [markdown]);
  const hasContent = markdown.trim().length > 0;

  const handleSnippet = (action: MarkdownSnippetAction) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? markdown.length;
    const end = el?.selectionEnd ?? markdown.length;
    const res = applyMarkdownSnippet(markdown, start, end, action);
    setMarkdown(res.nextText);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(res.cursorStart, res.cursorEnd);
    });
  };

  const handleCopyHtml = async () => {
    if (!hasContent || !rawHtml) return;
    await copy(rawHtml);
    toast.success(label('ui.copied'));
  };

  const handleDownloadMd = () => {
    if (!hasContent) return;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    download(blob, `document-${Date.now()}.md`);
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-m3-surface-container rounded-2xl p-3 sm:px-4">
        <div className="grid grid-cols-2 md:inline-flex gap-1.5 p-1 bg-m3-surface-lowest dark:bg-m3-surface-high rounded-xl border border-m3-outline-variant/40">
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            aria-pressed={resolvedTab === 'editor'}
            className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              resolvedTab === 'editor'
                ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                : 'text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container/60'
            }`}
          >
            <Code size={15} />
            <span>{label('ui.editor')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('split')}
            aria-pressed={resolvedTab === 'split'}
            className={`hidden md:flex min-h-[44px] px-4 rounded-lg text-xs font-semibold transition-colors items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              resolvedTab === 'split'
                ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                : 'text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container/60'
            }`}
          >
            <Columns2 size={15} />
            <span>{label('ui.dual_view')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            aria-pressed={resolvedTab === 'preview'}
            className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              resolvedTab === 'preview'
                ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                : 'text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container/60'
            }`}
          >
            <Eye size={15} />
            <span>{label('ui.preview')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyHtml}
            disabled={!hasContent}
            className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-1.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/55 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed"
          >
            {copied ? <Check size={15} className="text-m3-tertiary" /> : <Copy size={15} />}
            <span>{copied ? label('ui.copied') : label('ui.copy_html')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMd}
            disabled={!hasContent}
            className="min-h-[44px] px-5 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-1.5 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed"
          >
            <Download size={15} />
            <span>{label('ui.md_download_short')}</span>
          </button>
        </div>
      </div>

      {/* Main Editor & Preview Area */}
      <div
        className={`grid gap-6 ${
          resolvedTab === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        } items-stretch`}
      >
        {(resolvedTab === 'editor' || resolvedTab === 'split') && (
          <div className="flex flex-col bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3 min-h-[460px]">
            {/* Editor Header (aligned height min-h-[52px]) */}
            <div className="min-h-[52px] flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-m3-outline-variant/30">
              <div className="flex items-center gap-2">
                <Code size={16} className="text-m3-primary shrink-0" />
                <span className="text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.markdown_editor')}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMarkdown(getDefaultMarkdownSample(lang))}
                  className="min-h-[44px] px-3 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest transition-colors flex items-center gap-1.5"
                >
                  <RotateCcw size={14} />
                  <span>{label('ui.md_restore_sample')}</span>
                </button>
                <button
                  type="button"
                  disabled={!hasContent}
                  onClick={() => setMarkdown('')}
                  className="min-h-[44px] px-3 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/30 transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 size={14} />
                  <span>{label('ui.md_clear')}</span>
                </button>
              </div>
            </div>

            {/* Formatting Quick-Insert Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {FORMAT_ACTIONS.map(({ action, title, icon: Icon }) => (
                  <button
                    key={action}
                    type="button"
                    title={title}
                    aria-label={title}
                    onClick={() => handleSnippet(action)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/40 text-m3-on-surface hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                  >
                    <Icon size={15} />
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant">
                {stats.words.toLocaleString()} {label('ui.words')} ·{' '}
                {stats.characters.toLocaleString()} {label('ui.chars')}
              </span>
            </div>

            <textarea
              ref={textareaRef}
              aria-label={label('ui.markdown_editor')}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              placeholder={label('ui.placeholder_text')}
              className="flex-1 w-full min-h-[340px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 font-mono text-sm leading-relaxed text-m3-on-surface placeholder:text-m3-on-surface-variant/65 resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
            />
          </div>
        )}

        {(resolvedTab === 'preview' || resolvedTab === 'split') && (
          <div className="flex flex-col bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3 min-h-[460px]">
            {/* Preview Header (matching min-h-[52px]) */}
            <div className="min-h-[52px] flex items-center justify-between gap-2 pb-2 border-b border-m3-outline-variant/30">
              <div className="flex items-center gap-2">
                <Eye size={16} className="text-m3-tertiary shrink-0" />
                <span className="text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.preview')}
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/40 px-2.5 py-1 rounded-lg">
                HTML
              </span>
            </div>

            <div className="flex-1 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/40 p-5 overflow-y-auto">
              {hasContent ? (
                <div
                  className={PREVIEW_PROSE_CLASSES}
                  dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
                />
              ) : (
                <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-2.5">
                  <FileText size={38} className="text-m3-on-surface-variant/50" />
                  <p className="text-xs leading-relaxed text-m3-on-surface-variant max-w-[260px]">
                    {label('ui.md_preview_empty')}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <PrivacyShieldCard
        t={t}
        descKey="ui.markdown_privacy_desc"
        decorIcon={FileText}
      />
    </div>
  );
}

export default withErrorBoundary(MarkdownEditor);
