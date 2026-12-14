import React, { useCallback, useEffect, useState } from 'react';
import { outboundMessagesApi, type OutboundMessageRow } from '@api';

import EnquiriesPanel from './EnquiriesPanel';
import OutboundApprovalCard from './OutboundApprovalCard';
import PendingWorkList from './PendingWorkList';

const FONT = "'Manrope', sans-serif";

const PENDING_STATUSES: ReadonlyArray<OutboundMessageRow['status']> = ['staged', 'drafted'];

export interface OutboundApprovalQueueProps {
  nonprofitId: string;
}

/**
 * Every outbound message awaiting a named human, plus recent failures with
 * their reasons. Reads are RLS-scoped to the caller's active org membership;
 * every transition goes through the outbound-approval Edge function. Drafts
 * arrive from Phil's staging path or the stage API; this surface never
 * fabricates one.
 */
const OutboundApprovalQueue = ({ nonprofitId }: OutboundApprovalQueueProps) => {
  const [rows, setRows] = useState<OutboundMessageRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error } = await outboundMessagesApi.listForNonprofit(nonprofitId);
    if (error) {
      setLoadError('Could not load outbound messages.');
      setRows([]);
      return;
    }
    setLoadError(null);
    setRows(data);
  }, [nonprofitId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (rows === null) {
    return (
      <p style={{ fontFamily: FONT, color: 'var(--text-secondary, #666)' }}>
        Loading outbound messages...
      </p>
    );
  }

  const pending = rows.filter((row) => PENDING_STATUSES.includes(row.status));
  const failed = rows.filter((row) => row.status === 'failed');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontFamily: FONT }}>
      {loadError && (
        <div role="alert" style={{ color: 'var(--text-danger, #b91c1c)' }}>
          {loadError}
        </div>
      )}

      <EnquiriesPanel nonprofitId={nonprofitId} onStaged={() => void refresh()} />

      <PendingWorkList nonprofitId={nonprofitId} onStaged={() => void refresh()} />

      <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary, #1a1a1a)' }}>
        Awaiting approval
      </h3>
      {pending.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--text-secondary, #666)', fontSize: '0.9rem' }}>
          Nothing is waiting on you. Drafts staged by Phil or through the outbound API appear here
          for a named human to approve before anything sends.
        </p>
      ) : (
        pending.map((row) => (
          <OutboundApprovalCard
            key={row.id}
            message={row}
            nonprofitId={nonprofitId}
            onChanged={() => void refresh()}
          />
        ))
      )}

      {failed.length > 0 && (
        <>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary, #1a1a1a)' }}>
            Failed sends
          </h3>
          {failed.map((row) => (
            <OutboundApprovalCard
              key={row.id}
              message={row}
              nonprofitId={nonprofitId}
              onChanged={() => void refresh()}
            />
          ))}
        </>
      )}
    </div>
  );
};

export default OutboundApprovalQueue;
