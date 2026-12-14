import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programHandlers } from './programs';
import { programsApi } from '../../programs';

vi.mock('../../programs', () => ({
  programsApi: {
    list: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock('../../grants', () => ({ grantsApi: { queryGoals: vi.fn() } }));
vi.mock('../../../client', () => ({
  api: { query: vi.fn().mockResolvedValue({ data: [], error: null }) },
  default: { query: vi.fn().mockResolvedValue({ data: [], error: null }) },
}));

const PROGRAM_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const EXISTING_MODULE = {
  id: '11111111-2222-3333-4444-555555555555',
  type: 'kpi_strip',
  title: 'Headline numbers',
  layout: 'full',
  config: {},
  visibility: 'staff',
};

function programRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PROGRAM_ID,
    workspace_config: {
      creation_context: { source: 'phil_intake' },
      program_surface_v1: { surfaceVersion: 1, modules: [EXISTING_MODULE] },
    },
    ...overrides,
  };
}

const handler = programHandlers['program-surface-edit'];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(programsApi.list).mockResolvedValue({ data: [programRow()], error: null } as never);
  vi.mocked(programsApi.update).mockResolvedValue({
    data: { id: PROGRAM_ID },
    error: null,
  } as never);
});

describe('program-surface-edit handler', () => {
  it('appends the closed-set module and preserves the rest of workspace_config', async () => {
    const out = await handler(
      { programId: PROGRAM_ID, module: { type: 'inventory_catalog', title: 'Kit inventory' } },
      'np-1',
    );
    expect(out.success).toBe(true);
    const call = vi.mocked(programsApi.update).mock.calls[0];
    expect(call[0]).toBe('np-1');
    expect(call[1]).toBe(PROGRAM_ID);
    const cfg = call[2].workspace_config as Record<string, unknown>;
    expect(cfg.creation_context).toEqual({ source: 'phil_intake' });
    const surface = cfg.program_surface_v1 as { modules: Array<{ type: string; title: string }> };
    expect(surface.modules).toHaveLength(2);
    expect(surface.modules[0].type).toBe('kpi_strip');
    expect(surface.modules[1]).toMatchObject({ type: 'inventory_catalog', title: 'Kit inventory' });
    expect(out.message).toContain('Kit inventory');
  });

  it('creates the surface when the program has none yet', async () => {
    vi.mocked(programsApi.list).mockResolvedValue({
      data: [programRow({ workspace_config: null })],
      error: null,
    } as never);
    const out = await handler(
      { programId: PROGRAM_ID, module: { type: 'field_sites', title: '' } },
      'np-1',
    );
    expect(out.success).toBe(true);
    const cfg = vi.mocked(programsApi.update).mock.calls[0][2].workspace_config as Record<
      string,
      unknown
    >;
    const surface = cfg.program_surface_v1 as { modules: Array<{ title: string }> };
    // A blank title falls back to the type's default rather than an empty label.
    expect(surface.modules[0].title).toBe('Field sites');
  });

  it('refuses a module type outside the closed set without touching the row', async () => {
    const out = await handler(
      { programId: PROGRAM_ID, module: { type: 'evil_iframe', title: 'X' } },
      'np-1',
    );
    expect(out.success).toBe(false);
    expect(programsApi.update).not.toHaveBeenCalled();
  });

  it('refuses when the program already carries the module cap', async () => {
    const full = Array.from({ length: 8 }, (_, i) => ({
      ...EXISTING_MODULE,
      id: `11111111-2222-3333-4444-55555555555${i}`,
    }));
    vi.mocked(programsApi.list).mockResolvedValue({
      data: [
        programRow({
          workspace_config: { program_surface_v1: { surfaceVersion: 1, modules: full } },
        }),
      ],
      error: null,
    } as never);
    const out = await handler(
      { programId: PROGRAM_ID, module: { type: 'quick_links', title: 'Links' } },
      'np-1',
    );
    expect(out.success).toBe(false);
    expect(out.message).toContain('8 tools');
    expect(programsApi.update).not.toHaveBeenCalled();
  });

  it('refuses when the program is not in this workspace', async () => {
    vi.mocked(programsApi.list).mockResolvedValue({ data: [], error: null } as never);
    const out = await handler(
      { programId: PROGRAM_ID, module: { type: 'quick_links', title: 'Links' } },
      'np-1',
    );
    expect(out.success).toBe(false);
    expect(programsApi.update).not.toHaveBeenCalled();
  });
});
