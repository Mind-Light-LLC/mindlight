import api from '@api/client';

export interface OrgReportRevision {
  artifactId: string;
  nonprofitId: string;
  checkpointId: string;
  version: number;
  savedAt: string;
  actorId: string;
  doc: Record<string, unknown>;
}
interface ReportError {
  code: 'conflict' | 'forbidden' | 'unavailable' | 'invalid' | 'retry' | 'missing';
  message: string;
}
interface SaveReportInput {
  nonprofitId: string;
  artifactId: string;
  expectedVersion: number;
  requestId: string;
  action: 'save' | 'refresh' | 'review';
  doc: Record<string, unknown>;
}
interface ReportResult {
  data: OrgReportRevision | null;
  error: ReportError | null;
}
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
const nonempty = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
function receipt(value: unknown): OrgReportRevision | null {
  const row = record(value);
  if (
    !row ||
    !['artifactId', 'nonprofitId', 'checkpointId', 'actorId', 'savedAt'].every((k) =>
      nonempty(row[k]),
    ) ||
    !Number.isInteger(row.version) ||
    Number(row.version) < 1 ||
    !Number.isFinite(Date.parse(String(row.savedAt))) ||
    !record(row.doc)
  )
    return null;
  return row as unknown as OrgReportRevision;
}
function errorFor(value: unknown): ReportError {
  const code = record(value)?.code;
  if (code === '40001')
    return {
      code: 'conflict',
      message: 'Another person saved a newer revision. Reopen it before saving your changes.',
    };
  if (code === '42501')
    return {
      code: 'forbidden',
      message:
        'Active membership and financial reporting access are required. Ask your workspace administrator to check your access.',
    };
  if (code === 'PGRST202' || code === '42883')
    return {
      code: 'unavailable',
      message: 'Report saving is not available in this workspace yet. Keep your draft open.',
    };
  if (code === '22023' || code === '22P02')
    return {
      code: 'invalid',
      message:
        'The report or save request is invalid. Check its source details and refresh data when changing figures.',
    };
  return {
    code: 'retry',
    message: 'The save could not be confirmed. Keep your draft and retry the same save request.',
  };
}
const missing: ReportError = {
  code: 'missing',
  message:
    'This saved report revision is unavailable. Check your organization and access, then reopen the report list.',
};
export const orgReportArtifactsApi = {
  async save(input: SaveReportInput): Promise<ReportResult> {
    if (
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 0 ||
      ![input.nonprofitId, input.artifactId, input.requestId].every(nonempty)
    )
      return { data: null, error: errorFor({ code: '22023' }) };
    try {
      const result = await api.rpc('save_org_report_revision', {
        p_nonprofit_id: input.nonprofitId,
        p_artifact_id: input.artifactId,
        p_request_id: input.requestId,
        p_expected_version: input.expectedVersion,
        p_action: input.action,
        p_doc: input.doc,
      });
      if (result.error) return { data: null, error: errorFor(result.error) };
      const saved = receipt(result.data);
      if (
        !saved ||
        saved.nonprofitId !== input.nonprofitId ||
        saved.artifactId !== input.artifactId ||
        saved.checkpointId !== input.requestId ||
        saved.version !== input.expectedVersion + 1
      )
        return { data: null, error: errorFor(null) };
      return { data: saved, error: null };
    } catch (error) {
      return { data: null, error: errorFor(error) };
    }
  },
  async get(nonprofitId: string, artifactId: string, version?: number): Promise<ReportResult> {
    if (version !== undefined && (!Number.isInteger(version) || version < 1))
      return { data: null, error: errorFor({ code: '22023' }) };
    try {
      const parent = await api.supabase
        .from('org_artifacts')
        .select('id, version')
        .eq('nonprofit_id', nonprofitId)
        .eq('id', artifactId)
        .eq('kind', 'nonprofit_report')
        .is('deleted_at', null)
        .maybeSingle();
      if (parent.error) return { data: null, error: errorFor(parent.error) };
      if (!parent.data) return { data: null, error: missing };
      const expected = version ?? parent.data.version;
      const result = await api.supabase
        .from('org_artifact_versions')
        .select('id, artifact_id, nonprofit_id, version, doc, created_at, created_by')
        .eq('artifact_id', artifactId)
        .eq('nonprofit_id', nonprofitId)
        .eq('version', expected)
        .is('deleted_at', null)
        .maybeSingle();
      if (result.error) return { data: null, error: errorFor(result.error) };
      const row = result.data;
      const saved = row
        ? receipt({
            artifactId: row.artifact_id,
            nonprofitId: row.nonprofit_id,
            checkpointId: row.id,
            version: row.version,
            doc: row.doc,
            actorId: row.created_by,
            savedAt: row.created_at,
          })
        : null;
      return saved &&
        saved.artifactId === artifactId &&
        saved.nonprofitId === nonprofitId &&
        saved.version === expected
        ? { data: saved, error: null }
        : { data: null, error: missing };
    } catch (error) {
      return { data: null, error: errorFor(error) };
    }
  },
  async list(nonprofitId: string, offset = 0) {
    try {
      const result = await api.supabase
        .from('org_artifacts')
        .select('id, title, version, lifecycle_state, updated_at')
        .eq('nonprofit_id', nonprofitId)
        .eq('kind', 'nonprofit_report')
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .order('id')
        .limit(51)
        .range(offset, offset + 50);
      return {
        data: result.error ? [] : (result.data ?? []).slice(0, 50),
        hasMore: !result.error && (result.data?.length ?? 0) > 50,
        error: result.error ? errorFor(result.error) : null,
      };
    } catch (error) {
      return { data: [], hasMore: false, error: errorFor(error) };
    }
  },
  async history(nonprofitId: string, artifactId: string, offset = 0) {
    try {
      const result = await api.supabase
        .from('org_artifact_versions')
        .select('id, artifact_id, nonprofit_id, version, created_at, created_by, reason')
        .eq('nonprofit_id', nonprofitId)
        .eq('artifact_id', artifactId)
        .is('deleted_at', null)
        .order('version', { ascending: false })
        .limit(51)
        .range(offset, offset + 50);
      return {
        data: result.error ? [] : (result.data ?? []).slice(0, 50),
        hasMore: !result.error && (result.data?.length ?? 0) > 50,
        error: result.error ? errorFor(result.error) : null,
      };
    } catch (error) {
      return { data: [], hasMore: false, error: errorFor(error) };
    }
  },
};
