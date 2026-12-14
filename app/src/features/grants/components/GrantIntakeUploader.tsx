/**
 * GrantIntakeUploader: drag-and-drop PDF and Word (.docx, .doc) intake for grant NOFOs.
 */
import React, { useCallback, useRef, useState } from 'react';
import { grantsApi } from '@api';
import { AdaptiveIntentPanel, ADAPTIVE_CREATION_PRESETS } from '@features/creation-studio';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { extractGrantPdfPlainText } from '../utils/extractGrantPdfText';
import { buildWorkspaceFromExtract as deriveSeeds } from '../intake/buildWorkspaceFromExtract';
import GrantIntakeFeed from './GrantIntakeFeed';
import type { IntakeStatus, IntakeSourceAdapter } from '../types/intake';

export const GRANT_INTAKE_ACCEPT =
  '.pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface GrantIntakeUploaderProps {
  nonprofitId: string;
  onComplete: (applicationId: string, grantRow: Record<string, unknown>) => void;
  onCancel: () => void;
  adapter?: IntakeSourceAdapter;
}

type ErrorSubtype = 'invalid_type' | 'parse_failure' | 'network_error';

const ERROR_MESSAGES: Record<ErrorSubtype, string> = {
  invalid_type: 'Please upload a PDF or Word (.docx, .doc) file.',
  parse_failure: '',
  network_error: 'Connection error. Please check your internet and try again.',
};

function isWordDocumentFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return (
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    type === 'application/msword' ||
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

async function extractWordPlainText(file: File): Promise<string> {
  const buffer =
    typeof FileReader !== 'undefined'
      ? await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as ArrayBuffer);
          reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
          reader.readAsArrayBuffer(file);
        })
      : await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length >= 4 && view.getUint32(0, true) === 0x04034b50) {
    let offset = 0;
    while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const method = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const entryName = new TextDecoder().decode(
        bytes.subarray(offset + 30, offset + 30 + nameLen),
      );
      const start = offset + 30 + nameLen + extraLen;
      const end = start + compSize;
      if (end > bytes.length) break;
      if (entryName === 'word/document.xml') {
        const slice = bytes.subarray(start, end);
        const xmlBytes =
          method === 0
            ? slice
            : new Uint8Array(
                await new Response(
                  new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
                ).arrayBuffer(),
              );
        const plain = new TextDecoder('utf-8')
          .decode(xmlBytes)
          .replace(/<\/w:p>|<w:br[^>]*\/>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!plain) throw new Error('This Word document contains no readable text.');
        return plain;
      }
      offset = end;
    }
  }

  const raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const cleaned = Array.from(raw, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) throw new Error('Could not read text from this Word document.');
  return cleaned;
}

const isNetErr = (msg: string) => /network|timeout|fetch/i.test(msg);

const GrantIntakeUploader: React.FC<GrantIntakeUploaderProps> = ({
  nonprofitId,
  onComplete,
  onCancel,
  adapter,
}) => {
  const [status, setStatus] = useState<IntakeStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outlineAlreadyExists, setOutlineAlreadyExists] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [grantIntentChoice, setGrantIntentChoice] = useState(
    ADAPTIVE_CREATION_PRESETS.grant.defaultChoiceId,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fail = useCallback((subtype: ErrorSubtype, override?: string) => {
    setErrorMsg(override ?? ERROR_MESSAGES[subtype]);
    setStatus('error');
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isWord = isWordDocumentFile(file);
      if (!isPdf && !isWord) {
        fail('invalid_type');
        return;
      }

      try {
        setStatus('uploading');
        let text: string;
        try {
          text = adapter
            ? await adapter.extractText(file)
            : isWord
              ? await extractWordPlainText(file)
              : await extractGrantPdfPlainText(file);
        } catch (err) {
          fail('parse_failure', err instanceof Error ? err.message : 'Could not read file.');
          return;
        }

        setStatus('parsing');
        const titleGuess = file.name
          .replace(/\.(pdf|docx?)$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .split(' ')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');

        const { data, error: invokeErr } = await grantsApi.parseRfpIntake({
          nonprofitId,
          grantText: text,
          fileName: file.name,
          titleGuess,
        });
        if (invokeErr) {
          throw new Error((invokeErr as { message?: string }).message ?? 'NOFO extraction failed.');
        }
        const parseResult = (data as Record<string, unknown>) ?? {};
        const grantRow = (parseResult.grant as Record<string, unknown>) ?? {};
        const grantId = typeof grantRow.id === 'string' ? grantRow.id : null;
        if (!grantId) {
          fail('parse_failure', 'No grant record was returned from the extractor.');
          return;
        }

        setStatus('writing');
        const applicationId = await grantsApi.findApplicationIdByGrant(nonprofitId, grantId);
        if (!applicationId) {
          fail('parse_failure', 'Could not locate the created application record.');
          return;
        }

        const solicParsed =
          grantRow.solicitation_parsed &&
          typeof grantRow.solicitation_parsed === 'object' &&
          !Array.isArray(grantRow.solicitation_parsed)
            ? (grantRow.solicitation_parsed as Record<string, unknown>)
            : null;

        try {
          const { sections, milestones } = deriveSeeds(solicParsed);
          const scaffold = await grantsApi.scaffoldWorkspace({
            applicationId,
            nonprofitId,
            sections,
            milestones,
          });
          if (scaffold.skipped) setOutlineAlreadyExists(true);
        } catch (err) {
          console.warn('[GrantIntakeUploader] workspace scaffold error:', err);
        }

        setStatus('done');
        onComplete(applicationId, grantRow);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        fail(isNetErr(msg) ? 'network_error' : 'parse_failure', isNetErr(msg) ? undefined : msg);
      }
    },
    [adapter, fail, nonprofitId, onComplete],
  );

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (files && files.length > 0) void processFile(files[0]);
    },
    [processFile],
  );

  const showFeed =
    status === 'uploading' || status === 'parsing' || status === 'writing' || status === 'done';

  return (
    <div
      style={{
        ...neutralGlass('overlay'),
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        padding: '1.25rem',
        borderRadius: '1rem',
        minWidth: 320,
        maxWidth: 540,
        width: '100%',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '0.25rem',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: '1.05rem',
            letterSpacing: '-0.015em',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary, #0f172a)',
          }}
        >
          Add a grant from a NOFO
        </h2>
        <button
          type="button"
          onClick={onCancel}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--ml-color-text-muted, #64748b)',
            cursor: 'pointer',
            fontSize: '0.88rem',
            padding: '0.25rem 0.5rem',
          }}
        >
          Cancel
        </button>
      </div>

      {status === 'idle' && (
        <>
          <div style={{ marginBottom: '0.85rem' }}>
            <AdaptiveIntentPanel
              domain="grant"
              accent="#7C3AED"
              selectedChoiceId={grantIntentChoice}
              onSelectChoice={setGrantIntentChoice}
            />
          </div>
          <div
            role="button"
            tabIndex={0}
            aria-label="Drop a PDF or Word document here or click to browse"
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (status === 'idle') handleFiles(e.dataTransfer.files);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            style={{
              ...(isDragOver ? accentGlass('#9B59B6') : neutralGlass()),
              border: `2px dashed ${isDragOver ? '#9B59B6' : 'rgba(15,23,42,0.18)'}`,
              borderRadius: '0.75rem',
              padding: '2rem 1.5rem',
              textAlign: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s, background 0.15s',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: '0.95rem',
                color: 'var(--ml-color-text-primary, #334155)',
                fontWeight: 600,
              }}
            >
              Drop your NOFO or RFP PDF here
            </p>
            <p
              style={{
                margin: '0.4rem 0 0',
                fontSize: '0.82rem',
                color: 'var(--ml-color-text-muted, #64748b)',
              }}
            >
              or click to browse PDF or Word (.docx, .doc) files
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept={GRANT_INTAKE_ACCEPT}
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFiles(e.target.files);
              if (fileInputRef.current) fileInputRef.current.value = '';
            }}
            aria-label="Upload PDF or Word document"
          />
        </>
      )}

      {showFeed && <GrantIntakeFeed status={status} />}

      {status === 'done' && (
        <div
          role="status"
          style={{
            padding: '0.85rem 1rem',
            background: 'rgba(34,197,94,0.08)',
            border: '1px solid rgba(34,197,94,0.25)',
            borderRadius: '0.6rem',
            color: 'var(--ml-color-text-primary, #166534)',
            fontSize: '0.88rem',
          }}
        >
          {outlineAlreadyExists
            ? 'Outline already exists. Opening the existing workspace...'
            : 'Grant workspace created. Opening now...'}
        </div>
      )}

      {status === 'error' && errorMsg && (
        <div
          role="alert"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
            padding: '0.85rem 1rem',
            background: 'rgba(248,113,113,0.08)',
            border: '1px solid rgba(248,113,113,0.25)',
            borderRadius: '0.6rem',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.88rem',
              color: 'var(--ml-color-text-primary, #991b1b)',
            }}
          >
            {errorMsg}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatus('idle');
              setErrorMsg(null);
              setOutlineAlreadyExists(false);
            }}
            style={{
              ...neutralGlass(),
              alignSelf: 'flex-start',
              padding: '0.4rem 0.9rem',
              border: '1px solid rgba(15,23,42,0.2)',
              borderRadius: '0.5rem',
              fontSize: '0.82rem',
              cursor: 'pointer',
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            Try again
          </button>
        </div>
      )}

      {status === 'idle' && (
        <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--ml-color-text-muted, #94a3b8)' }}>
          Files larger than 50 MB may take longer or time out. Consider splitting very large
          packets.
        </p>
      )}
    </div>
  );
};

export default GrantIntakeUploader;
