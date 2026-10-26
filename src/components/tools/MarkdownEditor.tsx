import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState, useEffect } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { Download, Copy, Check, Eye, Code, FileText, RotateCcw } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import toast from 'react-hot-toast';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

const DEFAULT_MARKDOWN = `# Welcome to Lumea Markdown Studio
A lightning-fast, secure, and beautiful markdown editor.

### Features
* **Zero-Latency** Live Rendering
* **Real-time Sanitization** for secure viewing
* **Local Processing** - your data never touches a server

> "Simplicity is the ultimate sophistication."

\`\`\`javascript
function greet() {
  console.log("Hello, world!");
}
\`\`\`
`;

function MarkdownEditor({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [markdown, setMarkdown] = useState(DEFAULT_MARKDOWN);
  const [html, setHtml] = useState('');
  const [activeTab, setActiveTab] = useState<'editor' | 'preview' | 'split'>('split');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const parse = async () => {
      const parsed = await marked.parse(markdown);
      setHtml(parsed);
    };
    parse();
  }, [markdown]);

  const copyHtml = () => {
    navigator.clipboard.writeText(html);
    setCopied(true);
    toast.success(t('ui.copied'));
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadMd = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' });
    download(blob, 'document.md');
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      {/* Top Header / Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 shadow-xs">
        <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg w-fit">
          <button 
            type="button"
            onClick={() => setActiveTab('editor')}
            aria-pressed={activeTab === 'editor'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
              activeTab === 'editor' 
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs' 
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Code size={14} />
            {t('ui.editor')}
          </button>
          <button 
            type="button"
            onClick={() => setActiveTab('split')}
            aria-pressed={activeTab === 'split'}
            className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
              activeTab === 'split' 
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs' 
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <FileText size={14} />
            {t('ui.dual_view')}
          </button>
          <button 
            type="button"
            onClick={() => setActiveTab('preview')}
            aria-pressed={activeTab === 'preview'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
              activeTab === 'preview' 
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs' 
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Eye size={14} />
            {t('ui.preview')}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button 
            type="button"
            onClick={copyHtml}
            className="flex items-center gap-2 px-3.5 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-lg text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            {copied ? <Check size={14} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={14} />}
            {t('ui.copy_html')}
          </button>
          <button 
            type="button"
            onClick={downloadMd}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 rounded-lg text-xs font-bold transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
          >
            <Download size={14} />
            {t('ui.download_md')}
          </button>
        </div>
      </div>

      {/* Editor Main Area */}
      <div className={`grid gap-6 ${activeTab === 'split' ? 'md:grid-cols-2' : 'grid-cols-1'} min-h-[550px]`}>
        {/* Editor Pane */}
        {(activeTab === 'editor' || activeTab === 'split') && (
          <div className="flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-950">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
                <Code size={14} />
                {t('ui.markdown_editor')}
              </span>
              <button 
                type="button"
                onClick={() => setMarkdown('')}
                className="min-w-[32px] min-h-[32px] flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                aria-label={t('ui.clear_all')}
              >
                <RotateCcw size={14} />
              </button>
            </div>
            <textarea
              aria-label={t('ui.markdown_editor') || 'Markdown editor'}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              className="flex-1 w-full p-6 font-mono text-sm resize-none focus:outline-none bg-transparent leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
              placeholder={t('ui.placeholder_text')}
            />
          </div>
        )}

        {/* Preview Pane */}
        {(activeTab === 'preview' || activeTab === 'split') && (
          <div className="flex flex-col bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center bg-white dark:bg-zinc-900">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
                <Eye size={14} />
                {t('ui.preview')}
              </span>
            </div>
            <div 
              className="flex-1 w-full p-6 overflow-y-auto prose prose-zinc dark:prose-invert max-w-none prose-sm md:prose-base prose-headings:font-outfit prose-headings:font-bold"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default withErrorBoundary(MarkdownEditor);
