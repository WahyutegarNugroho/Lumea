import React, { useCallback } from 'react';
import { Upload, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';

const DEFAULT_MAX_DROPZONE_BYTES = 200 * 1024 * 1024;

interface DropzoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  lang?: string;
  badges?: string[];
  maxSizeBytes?: number;
}

export const Dropzone: React.FC<DropzoneProps> = ({
  onFilesSelected,
  accept = 'image/*',
  multiple = false,
  lang = 'en',
  badges,
  maxSizeBytes = DEFAULT_MAX_DROPZONE_BYTES,
}) => {
  const t = useTranslations(lang);

  const dropText = t('ui.drop_files') || 'Click or drag files to upload';
  const privacyNote =
    t('ui.privacy_note') || 'Your files are processed locally and never uploaded.';

  const filterOversizedFiles = useCallback(
    (incoming: File[]): File[] => {
      const valid = incoming.filter((f) => f.size <= maxSizeBytes);
      if (valid.length < incoming.length) {
        const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
        toast.error(
          lang === 'id'
            ? `Ukuran file melebihi batas maksimal ${maxMb} MB.`
            : lang === 'es'
              ? `El tamaño del archivo supera el límite máximo de ${maxMb} MB.`
              : `File size exceeds the ${maxMb} MB browser safety limit.`
        );
      }
      return valid;
    },
    [lang, maxSizeBytes]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const files = filterOversizedFiles(Array.from(e.dataTransfer.files));
      if (files.length > 0) {
        onFilesSelected(multiple ? files : [files[0]]);
      }
    },
    [filterOversizedFiles, onFilesSelected, multiple]
  );

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = filterOversizedFiles(Array.from(e.target.files));
      if (files.length > 0) {
        onFilesSelected(multiple ? files : [files[0]]);
      }
    }
  };

  const getBadges = () => {
    if (badges && badges.length > 0) return badges;
    const acc = (accept || '').toLowerCase();
    if (acc.includes('pdf')) return ['PDF'];
    if (acc === 'image/*' || acc.includes('image/*')) return ['JPG', 'PNG', 'WebP', 'SVG'];
    if (acc.includes('image/') || acc.includes('png') || acc.includes('jpg') || acc.includes('webp') || acc.includes('ico')) {
      const list: string[] = [];
      if (acc.includes('jpeg') || acc.includes('jpg')) list.push('JPG');
      if (acc.includes('png')) list.push('PNG');
      if (acc.includes('webp')) list.push('WebP');
      if (acc.includes('svg')) list.push('SVG');
      if (acc.includes('ico') || acc.includes('x-icon')) list.push('ICO');
      return list.length > 0 ? list : ['JPG', 'PNG', 'WebP'];
    }
    if (acc.includes('docx') && !acc.includes('.doc,') && !acc.includes('msword'))
      return ['DOCX'];
    if (acc.includes('word') || acc.includes('officedocument')) return ['DOCX', 'DOC'];
    if (acc.includes('excel') || acc.includes('spreadsheet')) return ['XLSX', 'XLS'];
    return ['Files'];
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className="group relative w-full min-h-[250px] border-2 border-dashed border-m3-outline-variant hover:border-m3-primary rounded-[28px] flex flex-col items-center justify-center p-8 transition-all duration-200 ease-m3 bg-m3-surface-low hover:bg-m3-primary-container/35 cursor-pointer overflow-hidden focus-within:ring-2 focus-within:ring-m3-primary focus-within:border-m3-primary"
    >
      <input
        type="file"
        aria-label={dropText}
        onChange={onFileChange}
        accept={accept}
        multiple={multiple}
        className="absolute inset-0 opacity-0 cursor-pointer z-20"
      />

      <div className="w-16 h-16 bg-m3-primary-container text-m3-on-primary-container rounded-2xl flex items-center justify-center mb-5 transition-all duration-200 ease-m3 group-hover:scale-105 group-hover:bg-m3-primary group-hover:text-m3-on-primary relative z-10">
        <Upload size={28} strokeWidth={2.2} />
      </div>

      <h3 className="text-xl font-bold text-m3-on-surface mb-2 font-outfit relative z-10 tracking-tight text-center">
        {dropText}
      </h3>
      <p className="text-m3-on-surface-variant text-sm text-center max-w-sm font-normal relative z-10 leading-relaxed">
        {privacyNote}
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-2 relative z-10">
        {getBadges().map((badge) => (
          <span
            key={badge}
            className="px-3.5 py-1 bg-m3-secondary-container text-m3-on-secondary-container rounded-full text-xs font-bold"
          >
            {badge}
          </span>
        ))}
      </div>

      <div className="mt-5 flex items-center gap-2 text-m3-on-surface-variant text-xs z-10 font-semibold">
        <FileText size={14} className="text-m3-primary" />
        <span>{t('ui.safe_secure_engine')}</span>
      </div>
    </div>
  );
};
