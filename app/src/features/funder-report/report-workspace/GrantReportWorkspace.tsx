import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { grantsApi, orgReportArtifactsApi } from '@api';
import {
  ReportEditorSaveError,
  useDocumentTheme,
  type ReportSaveRequest,
  type SavedReportRevision,
} from '@features/artifacts';
import { queryKeys } from '@lib/queryKeys';
import { letterheadFrom } from '@lib/export/reportStandards';
import { prepareGrantDraft } from './ui/reportDraft';
import { makeCreateRequest, readReport, saveReport, type SaveRequest } from './ui/reportRequests';
import { initialSetup, type SetupFields } from './ui/types';
import { GrantReportWorkspaceContent } from './GrantReportWorkspaceContent';
import {
  awardedGrantChoices,
  listedReports,
  makeNewReportProps,
  preparedRevision,
  type ReportListItem,
} from './workspaceModel';
import './reportWorkspace.css';

export interface GrantReportWorkspaceProps {
  nonprofitId: string | null | undefined;
  organizationName: string;
  actorId: string | null;
  /**
   * The organization record, for the letterhead every export prints
   * (Settings > Report standards). Optional: a caller without it gets the
   * document as it always printed.
   */
  nonprofit?: Record<string, unknown> | null;
  /**
   * A saved report to open straight into the Studio, from a door elsewhere
   * (the Board package card names the version it just saved). Changing it
   * opens that report; null leaves the list.
   */
  initialArtifactId?: string | null;
}

interface PreparedReport {
  fields: SetupFields;
  file: File | null;
}

type ListState = 'loading' | 'ready' | 'error';
type WorkspaceView = 'list' | 'new' | 'editor';

function useGrantReportData(nonprofitId: string | null | undefined) {
  const query = useQuery({
    queryKey: queryKeys.grants.list(nonprofitId),
    queryFn: async () => {
      const result = await grantsApi.list(nonprofitId);
      if (result.error) throw result.error;
      return result.data;
    },
    enabled: Boolean(nonprofitId),
    staleTime: 1000 * 60 * 5,
  });
  const grants = useMemo(() => awardedGrantChoices(query.data ?? []), [query.data]);
  const error =
    query.error instanceof Error
      ? query.error.message
      : query.error
        ? 'Grant records could not be loaded.'
        : null;

  return { grants, loading: query.isLoading, error };
}

interface ActiveGrantReportWorkspaceProps {
  nonprofitId: string;
  organizationName: string;
  actorId: string;
  initialArtifactId: string | null;
  nonprofit: Record<string, unknown> | null;
}

export function GrantReportWorkspace({
  nonprofitId,
  organizationName,
  actorId,
  initialArtifactId = null,
  nonprofit = null,
}: GrantReportWorkspaceProps) {
  if (!nonprofitId)
    return (
      <section aria-label="Reports" className="grant-report-workspace">
        <h2>Reports</h2>
        <p role="alert" className="grant-report-workspace__error">
          Choose an organization before preparing or opening a report.
        </p>
      </section>
    );

  if (!actorId || !actorId.trim())
    return (
      <section aria-label="Reports" className="grant-report-workspace">
        <h2>Reports</h2>
        <p role="alert" className="grant-report-workspace__error">
          Sign in again before preparing or opening a report.
        </p>
      </section>
    );

  return (
    <GrantReportWorkspaceSession
      key={`${nonprofitId}:${actorId}`}
      nonprofitId={nonprofitId}
      organizationName={organizationName}
      actorId={actorId}
      initialArtifactId={initialArtifactId}
      nonprofit={nonprofit}
    />
  );
}

function GrantReportWorkspaceSession({
  nonprofitId,
  organizationName,
  actorId,
  initialArtifactId,
  nonprofit,
}: ActiveGrantReportWorkspaceProps) {
  const grantState = useGrantReportData(nonprofitId);
  const theme = useDocumentTheme(nonprofitId, organizationName);
  // Derived once per record: the same head, footer and page every export prints.
  const letterhead = useMemo(() => (nonprofit ? letterheadFrom(nonprofit) : null), [nonprofit]);
  const grants = grantState.grants;
  const [view, setView] = useState<WorkspaceView>('list');
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [listState, setListState] = useState<ListState>('loading');
  const [listError, setListError] = useState('');
  const [fields, setFields] = useState<SetupFields>(() => ({ ...initialSetup }));
  const [file, setFile] = useState<File | null>(null);
  const [revision, setRevision] = useState<SavedReportRevision | null>(null);
  const [prepared, setPrepared] = useState<PreparedReport | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const loadReports = useCallback(async () => {
    setListState('loading');
    setListError('');
    const result = await orgReportArtifactsApi.list(nonprofitId);
    if (result.error) {
      setReports([]);
      setListState('error');
      setListError(result.error.message);
      return;
    }
    setReports(listedReports(result.data));
    setListState('ready');
  }, [nonprofitId]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const startReport = useCallback(() => {
    setError('');
    setFields({ ...initialSetup });
    setFile(null);
    setPrepared(null);
    setRevision(null);
    setView('new');
  }, []);

  const prepare = useCallback(async () => {
    setBusy('Preparing source records');
    setError('');
    const artifactId = crypto.randomUUID();
    try {
      const draft = await prepareGrantDraft(
        makeNewReportProps(nonprofitId, organizationName, actorId, grants, theme),
        fields,
        artifactId,
        file,
      );
      setPrepared({ fields: structuredClone(fields), file });
      setRevision(preparedRevision(artifactId, nonprofitId, actorId, draft.doc));
      setDirty(false);
      setView('editor');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The report draft could not be prepared.');
    } finally {
      setBusy('');
    }
  }, [actorId, fields, file, grants, nonprofitId, organizationName, theme]);

  const reopen = useCallback(
    async (artifactId: string) => {
      setBusy('Opening saved report');
      setError('');
      try {
        const saved = await readReport(nonprofitId, artifactId);
        setRevision(saved);
        setPrepared(null);
        setDirty(false);
        setView('editor');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'The saved report could not be opened.');
      } finally {
        setBusy('');
      }
    },
    [nonprofitId],
  );

  // A door elsewhere named a saved report: open it once per id. A dirty editor
  // keeps its draft; the person leaves it deliberately, then the door works.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!initialArtifactId || opened.current === initialArtifactId || dirty) return;
    opened.current = initialArtifactId;
    void reopen(initialArtifactId);
  }, [initialArtifactId, dirty, reopen]);

  const save = useCallback(async (input: ReportSaveRequest): Promise<SavedReportRevision> => {
    const request: SaveRequest =
      input.revision.version === 0
        ? makeCreateRequest(input.doc, input.requestId)
        : {
            nonprofitId: input.revision.nonprofitId,
            artifactId: input.revision.artifactId,
            expectedVersion: input.revision.version,
            requestId: input.requestId,
            action: input.action,
            doc: structuredClone({ ...input.doc }),
          };
    return saveReport(request);
  }, []);

  const refresh = useCallback(async () => {
    if (!revision || !prepared)
      throw new ReportEditorSaveError(
        'invalid',
        'The prepared report context is unavailable. Reopen the report list and prepare a new draft.',
      );
    const draft = await prepareGrantDraft(
      makeNewReportProps(nonprofitId, organizationName, actorId, grants, theme),
      prepared.fields,
      revision.artifactId,
      prepared.file,
    );
    return draft.doc;
  }, [actorId, grants, nonprofitId, organizationName, prepared, revision, theme]);

  const leaveEditor = useCallback(() => {
    if (!revision || dirty || revision.version === 0) return;
    setRevision(null);
    setPrepared(null);
    setDirty(false);
    setError('');
    setView('list');
    void loadReports();
  }, [dirty, loadReports, revision]);

  return (
    <GrantReportWorkspaceContent
      view={view}
      state={{
        letterhead,
        grants,
        theme,
        fields,
        file,
        revision,
        reports,
        listState,
        listError,
        error,
        busy,
        dirty,
        prepared: Boolean(prepared),
        grantsLoading: grantState.loading,
        grantsError: grantState.error,
      }}
      actions={{
        onStart: startReport,
        onBackToList: () => setView('list'),
        onPrepare: () => void prepare(),
        onReopen: (artifactId) => void reopen(artifactId),
        onSave: save,
        onRefresh: prepared ? refresh : undefined,
        onReload: (artifactId) => readReport(nonprofitId, artifactId),
        onLeaveEditor: leaveEditor,
        onRevisionChange: (saved) => {
          setRevision(saved);
          void loadReports();
        },
        onDirtyChange: setDirty,
        onFieldsChange: setFields,
        onFile: setFile,
        onLoadReports: () => void loadReports(),
      }}
    />
  );
}
