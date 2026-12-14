import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A source-level guard, not a behavioural one, because the defect was a
 * CONDITIONAL that skipped work: any test that drives the handler with a
 * normally-named file passes whether or not the trap exists. The only way to
 * pin its absence is to assert the branch is not in the file.
 *
 * What it did: `isNofoUpload` matched nofo / guideline / opportunity / rfp in
 * the filename, or nofo / guideline / eligibility in the message. On a match
 * the upload was guarded off, so the BYTES WENT NOWHERE; then a public URL was
 * polled five times from `phil_context_assets` (no live writer, zero rows);
 * then analyzeNofoEligibility ran with an empty pdfUrl and its throw was
 * swallowed. Users saw an attachment chip that looked successful.
 */
const source = readFileSync(
  resolve(process.cwd(), 'src/features/phil/hooks/philSendHandler.ts'),
  'utf8',
);

/** Strip comments so the explanatory note about the removal does not self-match. */
const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('the NOFO keyword trap stays dead', () => {
  it('has no isNofoUpload branch', () => {
    expect(code).not.toContain('isNofoUpload');
  });

  it('does not read phil_context_assets, a table with no live writer', () => {
    expect(code).not.toContain('phil_context_assets');
  });

  it('does not call the eligibility analyzer from the chat send path', () => {
    // It belongs in the grants intake path, which actually reads the PDF.
    expect(code).not.toContain('analyzeNofoEligibility');
  });

  it('uploads an attachment unconditionally, with no filename inspection', () => {
    expect(code).toContain('if (sentAttachment) {');
    for (const word of ['nofo', 'guideline', 'opportunity', 'rfp', 'eligibility']) {
      expect(code.toLowerCase()).not.toContain(`includes('${word}`);
    }
  });

  it('keeps a durable org copy alongside the ephemeral model copy', () => {
    expect(code).toContain('keepChatAttachment');
    // The ephemeral copy is still cleaned up after the turn.
    expect(code).toContain('removePhilAttachment');
  });
});
