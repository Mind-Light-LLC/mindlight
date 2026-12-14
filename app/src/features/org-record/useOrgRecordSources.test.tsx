import { describe, expect, it } from 'vitest';
import type { LibraryItem } from '@api';
import { moneyConnectedFromProviders, ownedFileCountFromLibrary } from './useOrgRecordSources';

function file(kind: LibraryItem['kind']): LibraryItem {
  return {
    id: `${kind}-1`,
    kind,
    title: 'Doc',
    discipline: null,
    folder: null,
    folderLabel: null,
    createdAt: null,
    url: null,
    mimeType: null,
    fileSizeBytes: null,
    previewable: false,
  };
}

describe('moneyConnectedFromProviders', () => {
  it('is true only for a connected accounting provider', () => {
    expect(moneyConnectedFromProviders([{ provider: 'quickbooks', connected: true }])).toBe(true);
    expect(moneyConnectedFromProviders([{ provider: 'FinancialEdge', connected: true }])).toBe(
      true,
    );
  });

  it('does not treat Stripe or a disconnected QBO as books', () => {
    expect(moneyConnectedFromProviders([{ provider: 'stripe', connected: true }])).toBe(false);
    expect(moneyConnectedFromProviders([{ provider: 'quickbooks', connected: false }])).toBe(false);
    expect(moneyConnectedFromProviders([])).toBe(false);
  });
});

describe('ownedFileCountFromLibrary', () => {
  it('counts workspace files and program artifacts, not chat uploads', () => {
    expect(
      ownedFileCountFromLibrary([
        file('workspace_file'),
        file('program_artifact'),
        file('chat_upload'),
      ]),
    ).toBe(2);
  });
});
