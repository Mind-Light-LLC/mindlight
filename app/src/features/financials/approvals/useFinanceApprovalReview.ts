import { useCallback, useEffect, useRef, useState } from 'react';
import {
  financeApprovalApi,
  type FinanceApprovalDecision,
  type FinanceApprovalState,
  type FinanceApprovalSubject,
} from '@api/domains/approvals';

function checked(
  data: FinanceApprovalState | null,
  subject: FinanceApprovalSubject,
): FinanceApprovalState {
  if (!data) throw new Error('No approval state returned. Reload before deciding.');
  const content = data.content;
  if (
    data.nonprofit_id !== subject.nonprofitId ||
    data.entity_id !== subject.entityId ||
    data.entity_type !== subject.entityType ||
    content.entity_type !== subject.entityType ||
    content.subject.id !== subject.entityId ||
    content.subject.nonprofit_id !== subject.nonprofitId ||
    (content.entity_type === 'invoice' &&
      (content.vendor.nonprofit_id !== subject.nonprofitId ||
        content.vendor.id !== content.subject.vendor_id))
  ) {
    throw new Error('Approval state does not match this record. Reload before deciding.');
  }
  return data;
}

function message(error: unknown): string {
  return error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
    ? error.message
    : 'Approval request failed.';
}

export function useFinanceApprovalReview(
  { nonprofitId, entityType, entityId }: FinanceApprovalSubject,
  onRecorded?: (state: FinanceApprovalState) => void | Promise<void>,
) {
  const [state, setState] = useState<FinanceApprovalState | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const sequence = useRef(0);
  const busy = useRef(false);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    busy.current = true;
    setState(null);
    setError(null);
    setWarning(null);
    setStatus('loading');
    try {
      const subject = { nonprofitId, entityType, entityId };
      const result = await financeApprovalApi.getState(subject);
      if (request !== sequence.current) return;
      if (result.error) throw result.error;
      setState(checked(result.data, subject));
    } catch (failure) {
      if (request === sequence.current) setError(message(failure));
    } finally {
      if (request === sequence.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  }, [nonprofitId, entityType, entityId]);

  useEffect(() => {
    void reload();
    return () => {
      sequence.current += 1;
    };
  }, [reload]);

  const decide = async (decision: FinanceApprovalDecision, note: string) => {
    if (
      busy.current ||
      !state ||
      error ||
      state.actor_decision ||
      state.rejected ||
      state.block_reason ||
      (decision === 'approve' && state.approved) ||
      (decision === 'reject' && !note.trim())
    )
      return;
    const request = ++sequence.current;
    busy.current = true;
    setStatus('saving');
    setWarning(null);
    try {
      const subject = { nonprofitId, entityType, entityId };
      const result = await financeApprovalApi.recordDecision({
        ...subject,
        expectedRevision: state.revision,
        expectedContentHash: state.content_hash,
        expectedPolicyRevision: state.policy_revision,
        expectedPolicyHash: state.policy_hash,
        decision,
        ...(decision === 'reject' ? { note: note.trim() } : {}),
      });
      if (request !== sequence.current) return;
      if (result.error) throw result.error;
      const next = checked(result.data, subject);
      setState(next);
      try {
        await onRecorded?.(next);
      } catch (failure) {
        if (request === sequence.current)
          setWarning(`Decision recorded. List refresh failed: ${message(failure)}`);
      }
    } catch (failure) {
      if (request === sequence.current)
        setError(
          `Decision not confirmed. ${message(failure)} Reload review before another decision.`,
        );
    } finally {
      if (request === sequence.current) {
        busy.current = false;
        setStatus('ready');
      }
    }
  };

  return { state, status, error, warning, reload, decide };
}
