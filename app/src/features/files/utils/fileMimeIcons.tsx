import { FileText, FileSpreadsheet, FileImage, File as FileIcon } from 'lucide-react';
import type { LibraryItem } from '@api';

export type OfficePreviewKind = 'spreadsheet' | 'docx' | 'text';

export function officeTextPreviewKind(item: {
  mimeType: string | null;
  title: string;
}): OfficePreviewKind | null {
  const mime = (item.mimeType ?? '').trim().toLowerCase();
  const title = item.title.trim().toLowerCase();

  if (
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel') ||
    mime === 'text/csv' ||
    mime === 'application/csv' ||
    mime === 'text/tab-separated-values' ||
    /\.(xlsx|xls|csv|tsv)$/.test(title)
  ) {
    return 'spreadsheet';
  }

  if (mime.includes('wordprocessingml.document') || title.endsWith('.docx')) {
    return 'docx';
  }

  if (
    mime.startsWith('text/plain') ||
    mime.startsWith('text/markdown') ||
    mime.startsWith('text/x-markdown') ||
    /\.(txt|md|markdown)$/.test(title)
  ) {
    return 'text';
  }

  return null;
}

export function mimeKind(
  mimeType: string | null,
  title: string,
): 'pdf' | 'image' | 'sheet' | 'doc' | 'text' | 'other' {
  const mime = (mimeType ?? '').toLowerCase();
  const name = title.toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)) return 'image';
  if (
    mime.includes('sheet') ||
    mime.includes('ms-excel') ||
    mime.includes('csv') ||
    /\.(xlsx?|csv|tsv)$/i.test(name)
  ) {
    return 'sheet';
  }
  if (mime.includes('word') || /\.(docx?|rtf)$/i.test(name)) return 'doc';
  if (mime.startsWith('text/') || /\.(txt|md|markdown)$/i.test(name)) return 'text';
  return 'other';
}

export function FileKindIcon({
  item,
  size = 16,
}: {
  item: Pick<LibraryItem, 'mimeType' | 'title'>;
  size?: number;
}) {
  const kind = mimeKind(item.mimeType, item.title);
  if (kind === 'pdf' || kind === 'doc' || kind === 'text') {
    return <FileText size={size} aria-hidden />;
  }
  if (kind === 'image') return <FileImage size={size} aria-hidden />;
  if (kind === 'sheet') return <FileSpreadsheet size={size} aria-hidden />;
  return <FileIcon size={size} aria-hidden />;
}

export function canInlinePreview(item: Pick<LibraryItem, 'url' | 'mimeType' | 'title'>): boolean {
  if (!item.url) return false;
  const kind = mimeKind(item.mimeType, item.title);
  if (kind === 'pdf' || kind === 'image') return true;
  return officeTextPreviewKind(item) !== null;
}
