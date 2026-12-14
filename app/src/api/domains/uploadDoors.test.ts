import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Source-level guards for three upload doors that each failed silently, plus a
 * repo-wide check that no NEW door bypasses the shared contract.
 *
 * These are source assertions rather than behavioural ones because all three
 * defects were absences: a File that was never held, a byte path that was never
 * called, a guard that was never applied. A behavioural test of the happy path
 * passes either way.
 */
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
/** Line comments first: a `/**` inside one would otherwise open a block that eats the file. */
const strip = (s: string) => s.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

describe('team chat no longer bypasses the contract', () => {
  const code = strip(read('src/features/team/internal/components/chat/FileSelectionModal.tsx'));

  it('does not import the supabase client, which only src/api may do', () => {
    expect(code).not.toContain("from '@lib/supabaseClient'");
  });

  it('uploads through the shared contract instead of supabase.storage', () => {
    expect(code).not.toContain('supabase.storage');
    expect(code).toContain('uploadWorkspaceFile');
    expect(code).toContain("source: 'team_chat'");
  });

  it('reads back a signed url, since nonprofit-assets is private', () => {
    expect(code).not.toContain('getPublicUrl');
    expect(code).toContain('resolveNonprofitAssetUrl');
  });
});

describe('the expense receipt is no longer a decoy', () => {
  const code = strip(
    read('src/features/financials/tabs/spending/expense-requests-section/QuickSubmitForm.tsx'),
  );

  it('holds the File, not just its name', () => {
    // It previously stored only e.target.files[0].name and never the File, so
    // the receipt could not have been uploaded even in principle.
    expect(code).toContain('setReceiptFile');
    expect(code).toContain('receiptFile');
  });

  it('uploads it and forwards a receipt_url on submit', () => {
    expect(code).toContain('uploadWorkspaceFile');
    expect(code).toContain("source: 'expense_receipt'");
    expect(code).toContain('receipt_url');
  });

  it('files it as finances, because this door genuinely knows what it is', () => {
    expect(code).toContain("discipline: 'finances'");
  });
});

describe('an event cover can never be persisted as base64', () => {
  const code = strip(read('src/features/events/event-creator/hooks/useEventCreatorLogic.ts'));

  /**
   * The WIRING half. The property itself (a data: URL never reaches the
   * persisted field) is proven behaviourally next to the function that holds
   * it, in `eventCreatorModel.test.ts`.
   *
   * This was `expect(code).toContain("startsWith('data:')")` against the hook.
   * On 2026-08-25 it went red in the release gate and blocked a production land
   * while the guard was intact: a refactor had extracted the submit payload out
   * of the hook into a pure `buildEventSubmitPayload` and carried the guard with
   * it. A source assertion cannot tell a move from a deletion, so it failed on a
   * change that was strictly an improvement.
   *
   * What is left here is the half a pure-function test genuinely cannot see:
   * that the hook submits through the builder at all. A perfect builder wired to
   * nothing would still persist base64.
   */
  it('submits through the payload builder, so the guard is on the real path', () => {
    expect(code).toContain('buildEventSubmitPayload');
    expect(code).toContain('onSubmit(');
  });

  it('clears the preview and surfaces an error when the upload fails', () => {
    expect(code).toContain('setImageUploadError');
  });
});

describe('no new door bypasses the contract', () => {
  it('keeps direct storage writes inside src/api', () => {
    // A door calling supabase.storage or api.upload directly skips validation,
    // the one path shape, classification, and the workspace_files record that
    // Phil's indexer is triggered by.
    //
    // This check flaked under full parallel suites (3 red runs during a heavy
    // multi-agent window on 2026-08-11, green in isolation every time) and two
    // rewrites never captured WHY, because the failure text carried no
    // diagnostics. So it is now hardened against every candidate mechanism at
    // once, each defensible on its own: anchored to this file's location, not
    // process.cwd(), so nothing that changes the working directory can repoint
    // the scan; scanning git-tracked files only, because the contract governs
    // COMMITTED code and concurrent scratch files are not doors; tolerating a
    // file that vanishes between listing and reading. And if it ever fails
    // again, the assertion message carries the offending paths and matched
    // lines, so the next reader starts with evidence instead of a hunt.
    const { execFileSync } = require('node:child_process') as typeof import('node:child_process');
    const { fileURLToPath } = require('node:url') as typeof import('node:url');
    const { join, dirname } = require('node:path') as typeof import('node:path');
    const { readFileSync: readAt } = require('node:fs') as typeof import('node:fs');

    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
    const tracked = execFileSync('git', ['ls-files', '-z', 'src'], { cwd: root, encoding: 'utf8' })
      .split('\0')
      .filter(Boolean);

    const offenders: string[] = [];
    for (const rel of tracked) {
      if (!/\.(ts|tsx|js|jsx|mjs)$/.test(rel)) continue;
      if (rel.startsWith('src/api/')) continue;
      if (rel.includes('.test.')) continue;
      let content = '';
      try {
        content = readAt(join(root, rel), 'utf8');
      } catch {
        continue; // vanished between listing and reading; not a committed door
      }
      if (content.includes('supabase.storage.from')) {
        const line = content.split('\n').find((l) => l.includes('supabase.storage.from')) ?? '';
        offenders.push(`${rel}: ${line.trim().slice(0, 120)}`);
      }
    }

    expect(offenders, `direct storage writes outside src/api (root=${root})`).toEqual([]);
  });
});
