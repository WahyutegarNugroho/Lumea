import React, { useCallback } from 'react';
import { Upload, FileText } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';

interface DropzoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  lang?: string;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onFilesSelected, accept = "image/*", multiple = false, lang = 'en' }) => {
  const t = useTranslations(lang);
  
  // Fallback texts
  const dropText = t('ui.drop_files') || 'Click or drag files to upload';
  const privacyNote = t('ui.privacy_note') || 'Your files are processed locally and never uploaded.';

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
  }, [onFilesSelected, multiple]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      onFilesSelected(multiple ? files : [files[0]]);
    }
  };

  // Determine which badges to show based on accept prop
  const getBadges = () => {
    const acc = accept || "";
    if (acc.includes('pdf')) return ['PDF'];
    if (acc.includes('image') || acc.includes('png') || acc.includes('jpg')) return ['JPG', 'PNG', 'WebP', 'SVG'];
    if (acc.includes('docx') && !acc.includes('.doc,') && !acc.includes('msword')) return ['DOCX'];
    if (acc.includes('word') || acc.includes('officedocument')) return ['DOCX', 'DOC'];
    if (acc.includes('excel') || acc.includes('spreadsheet')) return ['XLSX', 'XLS'];
    return ['Files'];
  };

  return (
    <div 
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className="group relative w-full min-h-[260px] border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col items-center justify-center p-8 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/50 cursor-pointer overflow-hidden bg-white dark:bg-zinc-950 focus-within:ring-2 focus-within:ring-zinc-900 dark:focus-within:ring-zinc-100 focus-within:border-zinc-900 dark:focus-within:border-zinc-100"
    >
      <input 
        type="file" 
        aria-label={dropText}
        onChange={onFileChange} 
        accept={accept} 
        multiple={multiple}
        className="absolute inset-0 opacity-0 cursor-pointer z-20"
      />
      
      <div className="w-14 h-14 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-lg flex items-center justify-center mb-6 border border-zinc-200 dark:border-zinc-800 transition-colors group-hover:bg-zinc-200 dark:group-hover:bg-zinc-800 relative z-10">
        <Upload size={28} strokeWidth={2} />
      </div>

      <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 mb-2 font-outfit relative z-10 tracking-tight text-center">{dropText}</h3>
      <p className="text-zinc-600 dark:text-zinc-400 text-sm text-center max-w-sm font-normal relative z-10 leading-relaxed">
        {privacyNote}
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-2 relative z-10">
        {getBadges().map(badge => (
          <span key={badge} className="px-3 py-1 bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 rounded-md text-[11px] font-mono font-medium">
            {badge}
          </span>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-2 text-zinc-500 dark:text-zinc-400 text-xs z-10 font-medium">
        <FileText size={14} />
        <span>{t('ui.safe_secure_engine')}</span>
      </div>
    </div>
  );
};
