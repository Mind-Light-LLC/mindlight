import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * workspaceLibrary aggregates created artifacts, chat uploads, and uploaded files
 * into one list, auto-filed by discipline + folder, failing soft per source. These
 * tests mock the supabase client and assert the classification per source, the
 * failed-upload skip, the fail-soft behaviour, the discipline/folder grouping, and
 * the upload-record write.
 */

const state: {
  programRows: unknown;
  contextRows: unknown;
  workspaceRows: unknown;
  programError: { message: string } | null;
  contextError: { message: string } | null;
  workspaceError: { message: string } | null;
  tables: string[];
  inserted: { table: string; values: Record<string, unknown> } | null;
} = {
  programRows: [],
  contextRows: [],
  workspaceRows: [],
  programError: null,
  contextError: null,
  workspaceError: null,
  tables: [],
  inserted: null,
};

vi.mock('../client', () => {
  function rowsFor(table: string) {
    if (table === 'program_artifacts')
      return { data: state.programRows, error: state.programError };
    if (table === 'phil_context_assets')
      return { data: state.contextRows, error: state.contextError };
    if (table === 'workspace_files')
      return { data: state.workspaceRows, error: state.workspaceError };
    return { data: [], error: null };
  }
  function builder(table: string) {
    const b = {
      eq: () => b,
      is: () => b,
      order: () => Promise.resolve(rowsFor(table)),
    };
    return b;
  }
  return {
    api: {
      supabase: {
        from: (table: string) => {
          state.tables.push(table);
          return {
            select: () => builder(table),
            insert: (values: Record<string, unknown>) => {
              state.inserted = { table, values };
              return {
                select: () => ({
                  single: () =>
                    Promise.resolve({ data: { id: 'new-id' }, error: state.workspaceError }),
                }),
              };
            },
          };
        },
      },
    },
  };
});

import {
  listLibraryItems,
  groupLibraryItems,
  addWorkspaceFile,
  type LibraryItem,
} from './workspaceLibrary';

beforeEach(() => {
  state.programRows = [];
  state.contextRows = [];
  state.workspaceRows = [];
  state.programError = null;
  state.contextError = null;
  state.workspaceError = null;
  state.tables = [];
  state.inserted = null;
});

describe('listLibraryItems', () => {
  it('auto-files created artifacts and chat uploads by discipline + folder', async () => {
    state.programRows = [
      { id: 'a1', title: 'Q2 grant', artifact_type: 'grant_proposal', created_at: '2026-06-01' },
    ];
    state.contextRows = [
      {
        id: 'c1',
        file_name: 'budget.xlsx',
        mime_type: 'application/vnd.ms-excel',
        public_url: 'https://files/budget.xlsx',
        assistant_key: 'financial',
        domain_tags: null,
        created_at: '2026-06-02',
        status: 'indexed',
      },
    ];

    const { data, error } = await listLibraryItems('org');
    expect(error).toBeNull();
    expect(data).toHaveLength(2);

    const artifact = data.find((i) => i.kind === 'program_artifact');
    expect(artifact).toMatchObject({
      title: 'Q2 grant',
      discipline: 'development',
      folder: 'grant-proposals',
      url: null,
    });

    const upload = data.find((i) => i.kind === 'chat_upload');
    expect(upload).toMatchObject({
      title: 'budget.xlsx',
      discipline: 'finances',
      folder: 'general',
      url: 'https://files/budget.xlsx',
      mimeType: 'application/vnd.ms-excel',
    });
  });

  it('includes uploaded workspace files, filed by their stored discipline', async () => {
    state.workspaceRows = [
      {
        id: 'w1',
        title: 'plan.pdf',
        mime_type: 'application/pdf',
        public_url: 'https://files/plan.pdf',
        discipline: 'programs',
        folder: 'impact',
        file_size_bytes: 2048,
        created_at: '2026-06-03',
      },
    ];
    const { data } = await listLibraryItems('org');
    const file = data.find((i) => i.kind === 'workspace_file');
    expect(file).toMatchObject({
      title: 'plan.pdf',
      discipline: 'programs',
      folder: 'impact',
      url: 'https://files/plan.pdf',
      fileSizeBytes: 2048,
      previewable: true,
    });
  });

  it('skips uploads whose processing failed', async () => {
    state.contextRows = [
      {
        id: 'ok',
        file_name: 'ok.pdf',
        assistant_key: 'grants',
        status: 'indexed',
        created_at: null,
      },
      {
        id: 'bad',
        file_name: 'bad.pdf',
        assistant_key: 'grants',
        status: 'failed',
        created_at: null,
      },
    ];
    const { data } = await listLibraryItems('org');
    expect(data).toHaveLength(1);
    expect(data[0].id).toBe('chat_upload-ok');
  });

  it('fails soft: a broken source surfaces an error but still returns the others', async () => {
    state.programError = { message: 'artifacts unavailable' };
    state.contextRows = [
      {
        id: 'c1',
        file_name: 'note.pdf',
        assistant_key: 'programs',
        status: 'indexed',
        created_at: null,
      },
    ];
    const { data, error } = await listLibraryItems('org');
    expect(data).toHaveLength(1);
    expect(data[0].discipline).toBe('programs');
    expect(error?.message).toBe('artifacts unavailable');
  });

  it('returns empty without querying when there is no org id', async () => {
    const { data } = await listLibraryItems('');
    expect(data).toEqual([]);
    expect(state.tables).toEqual([]);
  });
});

describe('groupLibraryItems', () => {
  function item(discipline: string | null, folder: string | null, id: string): LibraryItem {
    return {
      id,
      kind: 'program_artifact',
      title: id,
      discipline: discipline as LibraryItem['discipline'],
      folder,
      folderLabel: folder,
      createdAt: null,
      url: null,
      mimeType: null,
    };
  }

  it('builds the discipline-then-folder tree in canonical order, unfiled apart', () => {
    const grouped = groupLibraryItems([
      item('finances', 'budgets', 'b1'),
      item('development', 'grant-proposals', 'g1'),
      item(null, null, 'u1'),
    ]);

    expect(grouped.disciplines.map((d) => d.discipline)).toEqual(['development', 'finances']);
    expect(grouped.disciplines[0].folders[0]).toMatchObject({ folder: 'grant-proposals' });
    expect(grouped.unfiled.map((i) => i.id)).toEqual(['u1']);
  });

  it('omits empty folders and disciplines', () => {
    const grouped = groupLibraryItems([item('programs', 'impact', 'i1')]);
    expect(grouped.disciplines).toHaveLength(1);
    expect(grouped.disciplines[0].folders).toHaveLength(1);
    expect(grouped.disciplines[0].folders[0].folder).toBe('impact');
  });
});

describe('addWorkspaceFile', () => {
  it('inserts the file with the folder resolved from the chosen discipline', async () => {
    const { data, error } = await addWorkspaceFile({
      nonprofitId: 'org',
      title: 'plan.pdf',
      storagePath: 'org/plan.pdf',
      publicUrl: 'https://files/plan.pdf',
      mimeType: 'application/pdf',
      discipline: 'programs',
    });
    expect(error).toBeNull();
    expect(data?.id).toBe('new-id');
    expect(state.inserted?.table).toBe('workspace_files');
    expect(state.inserted?.values).toMatchObject({
      nonprofit_id: 'org',
      title: 'plan.pdf',
      storage_bucket: 'nonprofit-assets',
      discipline: 'programs',
      folder: 'general',
    });
  });

  it('honors an explicit folder valid for the discipline', async () => {
    await addWorkspaceFile({
      nonprofitId: 'org',
      title: 'roster.csv',
      storagePath: 'org/roster.csv',
      discipline: 'programs',
      folder: 'beneficiaries',
    });
    expect(state.inserted?.values).toMatchObject({
      discipline: 'programs',
      folder: 'beneficiaries',
    });
  });

  it('stores an unfiled file without inventing a discipline', async () => {
    await addWorkspaceFile({ nonprofitId: 'org', title: 'misc.txt', storagePath: 'org/misc.txt' });
    expect(state.inserted?.values).toMatchObject({ discipline: null, folder: null });
  });

  it('refuses to insert without an org or a storage path', async () => {
    const { data, error } = await addWorkspaceFile({
      nonprofitId: '',
      title: 'x',
      storagePath: '',
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(state.inserted).toBeNull();
  });
});
