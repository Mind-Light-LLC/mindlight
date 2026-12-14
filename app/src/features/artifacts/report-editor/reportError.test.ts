import { describe, expect, it } from 'vitest';
import { reportError } from './model';
import { ReportEditorSaveError } from './types';

describe('report failure classification', () => {
  it.each(['conflict', 'forbidden', 'unavailable', 'invalid', 'retry', 'missing'] as const)(
    'preserves the supported %s category from an independent error class',
    (code) => {
      const source = Object.assign(new Error('The workspace rejected this save.'), {
        name: 'ReportWorkspaceError',
        code,
      });
      const failure = reportError(source);
      expect(failure).toBeInstanceOf(ReportEditorSaveError);
      expect(failure.code).toBe(code);
      expect(failure.message).toBe(source.message);
    },
  );

  it('retains a classified editor error without wrapping it', () => {
    const failure = new ReportEditorSaveError('conflict', 'A newer version exists.');
    expect(reportError(failure)).toBe(failure);
  });

  it('accepts a structured failure without requiring an Error prototype', () => {
    expect(reportError({ code: 'conflict', message: 'A newer version exists.' })).toMatchObject({
      code: 'conflict',
      message: 'A newer version exists.',
    });
  });

  it.each(['success', 409, null, undefined])('refuses unsupported category %s', (code) => {
    const source = Object.assign(new Error('The action failed.'), { code });
    expect(reportError(source)).toMatchObject({
      code: 'unavailable',
      message: 'The action failed.',
    });
  });

  it.each([undefined, null, 17, {}, { message: 42 }, { message: '   ' }])(
    'provides readable fallback text for malformed failure %s',
    (source) => {
      expect(reportError(source)).toMatchObject({
        code: 'unavailable',
        message: 'The report action failed. Your edits are retained.',
      });
    },
  );
});
