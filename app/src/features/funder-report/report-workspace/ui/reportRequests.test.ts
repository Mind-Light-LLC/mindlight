import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportFixture } from './workspaceFixture.testData';
import { makeCreateRequest, readReport, saveReport } from './reportRequests';

const api = vi.hoisted(() => ({ save: vi.fn(), get: vi.fn() }));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  orgReportArtifactsApi: api,
}));

beforeEach(() => vi.resetAllMocks());

describe('saved report request integrity', () => {
  it('captures one first-save request and retains identical bytes on an unconfirmed retry', async () => {
    const revision = reportFixture();
    const request = makeCreateRequest(revision.doc, 'request-1');
    api.save.mockResolvedValueOnce({
      data: null,
      error: { code: 'retry', message: 'Save unconfirmed.' },
    });
    api.save.mockResolvedValueOnce({
      data: { ...structuredClone(revision), checkpointId: 'request-1' },
      error: null,
    });
    revision.doc.attrs.reporting.title = 'Edited after capture';
    await expect(saveReport(request)).rejects.toMatchObject({ code: 'retry' });
    const saved = await saveReport(request);
    expect(api.save.mock.calls[0][0]).toEqual(api.save.mock.calls[1][0]);
    expect(saved.doc.attrs.reporting.title).toBe('Quarterly grant report');
    expect(api.save.mock.calls[1][0]).toMatchObject({ expectedVersion: 0, requestId: 'request-1' });
  });

  it.each(['nonprofitId', 'artifactId', 'checkpointId'] as const)(
    'rejects an acknowledgement with different %s',
    async (key) => {
      const revision = reportFixture();
      api.save.mockResolvedValue({ data: { ...revision, [key]: 'other' }, error: null });
      await expect(
        saveReport(makeCreateRequest(revision.doc, revision.checkpointId)),
      ).rejects.toMatchObject({ code: 'retry' });
    },
  );

  it('rejects a changed document or unexpected version even when the envelope parses', async () => {
    const revision = reportFixture();
    const request = makeCreateRequest(revision.doc, revision.checkpointId);
    api.save.mockResolvedValue({ data: { ...revision, version: 2 }, error: null });
    await expect(saveReport(request)).rejects.toMatchObject({ code: 'retry' });
    revision.doc.attrs.reporting.title = 'Wrong document';
    api.save.mockResolvedValue({ data: revision, error: null });
    await expect(saveReport(request)).rejects.toMatchObject({ code: 'retry' });
  });

  it('keeps explicit conflict and unavailable errors actionable', async () => {
    const revision = reportFixture();
    for (const code of ['conflict', 'unavailable']) {
      api.save.mockResolvedValue({ data: null, error: { code, message: 'Keep your draft open.' } });
      await expect(saveReport(makeCreateRequest(revision.doc, 'request-1'))).rejects.toMatchObject({
        code,
      });
    }
  });

  it('validates organization and report identity before reopening', async () => {
    const revision = reportFixture();
    api.get.mockResolvedValue({ data: revision, error: null });
    await expect(readReport(revision.nonprofitId, revision.artifactId)).resolves.toEqual(revision);
    await expect(readReport('different-org', revision.artifactId)).rejects.toMatchObject({
      code: 'invalid',
    });
    api.get.mockResolvedValue({
      data: null,
      error: { code: 'missing', message: 'Report unavailable.' },
    });
    await expect(readReport(revision.nonprofitId, revision.artifactId)).rejects.toMatchObject({
      code: 'missing',
    });
  });
});
