import { beforeEach, describe, expect, it, vi } from 'vitest';
import { orgReportArtifactsApi } from './orgReportArtifacts';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('@api/client', () => ({ default: { rpc: mocks.rpc, supabase: { from: mocks.from } } }));
const artifactId = '10000000-0000-4000-8000-000000000001';
const requestId = '20000000-0000-4000-8000-000000000001';
const doc = {
  type: 'doc',
  content: [],
  attrs: {
    reporting: {
      reportId: artifactId,
      scope: { nonprofitId: 'org1' },
    },
  },
};
const input = {
  nonprofitId: 'org1',
  artifactId,
  requestId,
  expectedVersion: 0,
  action: 'save' as const,
  doc,
};
const receipt = {
  artifactId,
  nonprofitId: 'org1',
  checkpointId: requestId,
  version: 1,
  savedAt: '2026-09-10T00:00:00Z',
  actorId: 'staff1',
  doc,
};

function queryResult(data: unknown, error: unknown = null) {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    is: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    range: vi.fn(),
    maybeSingle: vi.fn(),
    then: (resolve: (value: { data: unknown; error: unknown }) => unknown) =>
      Promise.resolve(resolve({ data, error })),
  };
  for (const method of [chain.select, chain.eq, chain.is, chain.order, chain.limit, chain.range])
    method.mockReturnValue(chain);
  chain.maybeSingle.mockResolvedValue({ data, error });
  mocks.from.mockReturnValueOnce(chain);
  return chain;
}
beforeEach(() => vi.resetAllMocks());

describe('atomic report save receipt', () => {
  it('sends an explicit expected version and stable request identity', async () => {
    mocks.rpc.mockResolvedValue({ data: receipt, error: null });
    expect(await orgReportArtifactsApi.save(input)).toEqual({ data: receipt, error: null });
    expect(mocks.rpc).toHaveBeenCalledWith('save_org_report_revision', {
      p_nonprofit_id: 'org1',
      p_artifact_id: artifactId,
      p_request_id: requestId,
      p_expected_version: 0,
      p_action: 'save',
      p_doc: doc,
    });
  });
  it('keeps the request identity when an ambiguous save is retried', async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: null, error: new Error('network lost') })
      .mockResolvedValueOnce({ data: receipt, error: null });
    expect((await orgReportArtifactsApi.save(input)).error?.code).toBe('retry');
    expect((await orgReportArtifactsApi.save(input)).data?.checkpointId).toBe(requestId);
    expect(mocks.rpc.mock.calls[0]).toEqual(mocks.rpc.mock.calls[1]);
  });
  it.each([
    ['40001', 'conflict'],
    ['42501', 'forbidden'],
    ['PGRST202', 'unavailable'],
    ['42883', 'unavailable'],
    ['22023', 'invalid'],
  ])('maps %s to a recoverable %s error', async (code, expected) => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code, message: 'private SQL details' } });
    const result = await orgReportArtifactsApi.save(input);
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe(expected);
    expect(result.error?.message).not.toContain('private SQL');
  });
  it.each([
    null,
    {},
    { ...receipt, nonprofitId: 'org2' },
    { ...receipt, version: 7 },
    { ...receipt, checkpointId: 'different' },
    { ...receipt, actorId: '' },
  ])('does not acknowledge a missing or mismatched receipt: %j', async (data) => {
    mocks.rpc.mockResolvedValue({ data, error: null });
    const result = await orgReportArtifactsApi.save(input);
    expect(result.data).toBeNull();
    expect(result.error).not.toBeNull();
  });
  it.each([-1, 0.5, Number.NaN])(
    'rejects invalid expected version %s before writing',
    async (version) => {
      expect(
        (await orgReportArtifactsApi.save({ ...input, expectedVersion: version })).error?.code,
      ).toBe('invalid');
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );
  it('returns a recoverable error when the transport throws', async () => {
    mocks.rpc.mockRejectedValue(new Error('disconnected'));
    expect((await orgReportArtifactsApi.save(input)).error?.code).toBe('retry');
  });
});

describe('saved report reads', () => {
  it('loads the parent and exact checkpoint within the same nonprofit', async () => {
    const parent = queryResult({ id: artifactId, version: 3 });
    const version = queryResult({
      id: requestId,
      artifact_id: artifactId,
      nonprofit_id: 'org1',
      version: 3,
      created_at: receipt.savedAt,
      created_by: 'staff1',
      doc,
    });
    const result = await orgReportArtifactsApi.get('org1', artifactId);
    expect(parent.eq).toHaveBeenCalledWith('nonprofit_id', 'org1');
    expect(parent.eq).toHaveBeenCalledWith('kind', 'nonprofit_report');
    expect(version.eq).toHaveBeenCalledWith('version', 3);
    expect(version.eq).toHaveBeenCalledWith('nonprofit_id', 'org1');
    expect(result.data?.version).toBe(3);
  });
  it('cannot use a readable version to bypass an inaccessible parent', async () => {
    queryResult(null);
    expect((await orgReportArtifactsApi.get('org2', artifactId)).error?.code).toBe('missing');
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });
  it('fails if a saved parent has no matching checkpoint', async () => {
    queryResult({ id: artifactId, version: 1 });
    queryResult(null);
    expect((await orgReportArtifactsApi.get('org1', artifactId)).error?.code).toBe('missing');
  });
  it('uses an explicit historical revision without changing the current parent', async () => {
    queryResult({ id: artifactId, version: 4 });
    const version = queryResult({
      id: requestId,
      artifact_id: artifactId,
      nonprofit_id: 'org1',
      version: 1,
      created_at: receipt.savedAt,
      created_by: 'staff1',
      doc,
    });
    expect((await orgReportArtifactsApi.get('org1', artifactId, 1)).data?.version).toBe(1);
    expect(version.eq).toHaveBeenCalledWith('version', 1);
  });
});
