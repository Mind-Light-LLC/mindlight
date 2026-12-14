import { useEffect, useRef, useState } from 'react';
import { reviewAfterReportEdit } from '../reporting/validateReport';
import type { ReportSnapshot, SavedReportRevision } from '../reporting/types';
import { checkedAcknowledgement, copy, editorLoadingIssue, equal, reportError } from './model';
import { ReportEditorSaveError, type ReportEditorProps, type ReportSaveRequest } from './types';

const sameReport = (a: SavedReportRevision, b: SavedReportRevision) =>
  a.artifactId === b.artifactId && a.nonprofitId === b.nonprofitId;
export function useReportDraft(props: ReportEditorProps) {
  const { onDirtyChange } = props;
  const [saved, setSaved] = useState(() => copy(props.revision));
  const [draft, setDraft] = useState(() => copy(props.revision.doc));
  const [epoch, setEpoch] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<ReportEditorSaveError | null>(null);
  const [proposal, setProposal] = useState<ReportSnapshot | null>(null);
  const [latest, setLatest] = useState<SavedReportRevision | null>(null);
  const [conflict, setConflict] = useState(false);
  const failed = useRef<ReportSaveRequest | null>(null);
  const running = useRef(false);
  const mounted = useRef(true);
  const current = useRef(props);
  current.current = props;
  const dirty = !equal(draft, saved.doc);
  const unsettled = Boolean(failed.current);
  const guarded = dirty || Boolean(busy) || unsettled;
  const loadingIssue = editorLoadingIssue(saved);
  const incoming =
    !sameReport(props.revision, saved) ||
    props.revision.version > saved.version ||
    (props.revision.version === saved.version && props.revision.checkpointId !== saved.checkpointId)
      ? props.revision
      : null;

  function accept(revision: SavedReportRevision, notify = true) {
    const next = copy(revision);
    setSaved(next);
    setDraft(copy(next.doc));
    setEpoch((v) => v + 1);
    setError(null);
    setProposal(null);
    setLatest(null);
    setConflict(false);
    failed.current = null;
    if (notify && sameReport(current.current.revision, next))
      current.current.onRevisionChange?.(copy(next));
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      current.current.onDirtyChange?.(false);
    };
  }, []);
  useEffect(() => {
    if (incoming && !guarded) accept(incoming, false);
  });
  useEffect(() => {
    onDirtyChange?.(guarded);
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    if (guarded) window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [guarded, onDirtyChange]);

  function edit(next: ReportSnapshot) {
    if (running.current || incoming || loadingIssue) return;
    const doc = copy(next);
    doc.attrs.reporting.review = reviewAfterReportEdit(draft, doc);
    setDraft(doc);
    setProposal(null);
    if (failed.current && !equal(failed.current.doc, doc)) {
      failed.current = null;
      setError(null);
    }
  }
  async function perform<T>(label: string, action: () => Promise<T>): Promise<T | undefined> {
    if (running.current || incoming || loadingIssue) return undefined;
    running.current = true;
    setBusy(label);
    setError(null);
    try {
      return await action();
    } catch (cause) {
      if (mounted.current) {
        const failure = reportError(cause);
        setError(failure);
        if (failure.code === 'conflict') setConflict(true);
      }
      return undefined;
    } finally {
      running.current = false;
      if (mounted.current) setBusy('');
    }
  }
  async function save(action: ReportSaveRequest['action'] = 'save', source = draft) {
    if (conflict || (action === 'review' && dirty)) return;
    const doc = copy(source);
    if (action !== 'review')
      doc.attrs.reporting.review = {
        status: 'draft',
        reviewerId: null,
        reviewedAt: null,
        reviewedRevision: null,
        reviewedArtifactId: null,
        reviewedCheckpointId: null,
      };
    await perform('Saving report', async () => {
      const issue = editorLoadingIssue({ ...saved, doc });
      if (issue) throw new ReportEditorSaveError('invalid', issue);
      const request =
        failed.current?.action === action && equal(failed.current.doc, doc)
          ? failed.current
          : { revision: copy(saved), doc, action, requestId: crypto.randomUUID() };
      failed.current = copy(request);
      const result = checkedAcknowledgement(request, await props.onSave(copy(request)));
      if (mounted.current) accept(result);
    });
  }
  async function refresh() {
    if (!props.onRefresh || dirty) return;
    const candidate = await perform('Checking source data', props.onRefresh);
    if (!candidate || !mounted.current) return;
    const issue = editorLoadingIssue({ ...saved, doc: candidate });
    if (issue || !equal(candidate.attrs.reporting.scope, saved.doc.attrs.reporting.scope)) {
      const detail = issue ?? 'The refreshed scope changed. Open a separate report for that scope.';
      setError(new ReportEditorSaveError('invalid', detail));
      return;
    }
    setProposal(copy(candidate));
  }
  async function reload() {
    if (!props.onReload) return;
    const candidate = await perform('Loading latest version', props.onReload);
    if (!candidate || !mounted.current) return;
    const issue = editorLoadingIssue(candidate);
    if (issue || !sameReport(candidate, saved) || candidate.version < saved.version) {
      const detail =
        issue ?? 'The latest version does not match this report. Your draft is retained.';
      setError(new ReportEditorSaveError('invalid', detail));
      return;
    }
    setLatest(copy(candidate));
  }
  return {
    saved,
    draft,
    epoch,
    busy,
    dirty,
    error,
    loadingIssue,
    incoming,
    proposal,
    latest,
    conflict,
    retry: unsettled,
    retrySave: () => failed.current && save(failed.current.action, failed.current.doc),
    edit,
    save,
    perform,
    refresh,
    reload,
    accept,
    setError,
    setProposal,
    setLatest,
  };
}
