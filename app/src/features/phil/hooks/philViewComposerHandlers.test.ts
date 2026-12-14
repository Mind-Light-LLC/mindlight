import type { ChangeEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  PHIL_COMPOSER_ACCEPT,
  PHIL_STAGE_DOCUMENT_EVENT,
  claimPhilStageDocumentEvent,
  handlePhilComposerFileChange,
  parsePhilStageDocumentEvent,
  validatePhilComposerAttachment,
} from './philViewComposerHandlers';

describe('philViewComposerHandlers', () => {
  it('declares multi-format accept tokens across OOXML Office, spreadsheet, text, PDF, and image types without legacy OLE2', () => {
    for (const token of [
      '.pdf',
      '.docx',
      '.xlsx',
      '.csv',
      '.txt',
      '.md',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ]) {
      expect(PHIL_COMPOSER_ACCEPT).toContain(token);
    }
    expect(PHIL_COMPOSER_ACCEPT.split(',')).not.toContain('.doc');
    expect(PHIL_COMPOSER_ACCEPT.split(',')).not.toContain('.xls');
  });

  it('accepts .docx, .xlsx, .csv, .txt, and .md files even with empty browser MIME and rejects legacy .doc/.xls with conversion copy', () => {
    const cases: Array<[string, string]> = [
      [
        'APCC_Bylaws.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      [
        'QuickBooks_Donors.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ],
      ['donors.csv', 'text/csv'],
      ['notes.txt', 'text/plain'],
      ['handbook.md', 'text/markdown'],
      ['empty-mime-bylaws.docx', ''],
      ['octet-donors.csv', 'application/octet-stream'],
    ];

    for (const [name, type] of cases) {
      const setAttachment = vi.fn();
      const onRejected = vi.fn();
      const file = new File(['content'], name, { type });
      const event = {
        target: { files: [file], value: name },
      } as unknown as ChangeEvent<HTMLInputElement>;

      expect(handlePhilComposerFileChange(event, setAttachment, onRejected), name).toBe(true);
      expect(setAttachment).toHaveBeenCalledWith(file);
      expect(onRejected).not.toHaveBeenCalled();
    }

    for (const [legacyName, legacyType] of [
      ['Legacy_Bylaws.doc', 'application/msword'],
      ['Legacy_Ledger.xls', 'application/vnd.ms-excel'],
    ] as const) {
      expect(
        validatePhilComposerAttachment(new File(['ole2'], legacyName, { type: legacyType })),
      ).toEqual({
        ok: false,
        message:
          'Legacy .doc and .xls files cannot be read directly. Save the file as .docx, .xlsx, .pdf, or .csv and attach it again.',
      });
    }
  });

  it('rejects active-content SVG and unsupported archive files with clear messages', () => {
    const svgCheck = validatePhilComposerAttachment(
      new File(['<svg/>'], 'xss.svg', { type: 'image/svg+xml' }),
    );
    expect(svgCheck).toEqual({
      ok: false,
      message: expect.stringMatching(/security reasons/i),
    });

    const zipCheck = validatePhilComposerAttachment(
      new File(['PK'], 'bundle.zip', { type: 'application/zip' }),
    );
    expect(zipCheck).toEqual({
      ok: false,
      message:
        'Phil can read PDF, Word (.docx), Excel (.xlsx), CSV, text, Markdown, JPEG, PNG, GIF, and WebP files.',
    });
  });

  it('parses and claims mindlight:phil-stage-document events once across listeners', () => {
    const event = new CustomEvent(PHIL_STAGE_DOCUMENT_EVENT, {
      detail: {
        id: 'workspace_file-wf-123',
        title: 'FY26 Audit Packet.pdf',
      },
    });

    const parsed = parsePhilStageDocumentEvent(event);
    expect(parsed).toEqual({
      prompt: 'Stage workspace updates from "FY26 Audit Packet.pdf" (workspaceFileId: wf-123).',
      workspaceFileId: 'wf-123',
      title: 'FY26 Audit Packet.pdf',
      submit: true,
    });

    expect(claimPhilStageDocumentEvent(event)).toEqual(parsed);
    expect(claimPhilStageDocumentEvent(event)).toBeNull();
  });
});
