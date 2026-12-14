/**
 * Attachment modality helpers for Phil routing and telemetry.
 */
import { inferPhilFileKind } from './philContextAttachment';

export type PhilAttachmentModality =
  'text' | 'pdf' | 'image' | 'spreadsheet' | 'document' | 'other';

export function fileToPhilAttachmentModality(file: File): PhilAttachmentModality {
  const kind = inferPhilFileKind(file);
  if (
    kind === 'pdf' ||
    kind === 'image' ||
    kind === 'spreadsheet' ||
    kind === 'text' ||
    kind === 'document'
  ) {
    return kind;
  }
  return 'other';
}
