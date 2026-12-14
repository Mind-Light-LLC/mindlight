import React, { useCallback, useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { fieldProposalReviewApi, type FieldProposal } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';

import FieldReportCard from './FieldReportCard';

const FONT = "'Manrope', sans-serif";

const SECTION_STYLE: React.CSSProperties = {
  borderRadius: '22px',
  padding: '20px 24px 22px',
  background: '#fdfcf8',
  border: '1px solid rgba(146, 112, 44, 0.18)',
  boxShadow: '0 14px 40px rgba(97, 74, 32, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const KICKER_STYLE: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.12em',
  color: '#4338ca',
};

const ROW_BOX_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '10px 12px',
  borderRadius: '12px',
  background: 'rgba(146, 112, 44, 0.05)',
};

const WHAT_ACCEPT_DOES = [
  {
    title: 'Enters the program record',
    body: 'Under Field, on the session it describes.',
  },
  {
    title: 'Phil opens a case if it names a person',
    body: 'Follow-up questions become a case on the participant record.',
  },
  {
    title: 'The volunteer hears back',
    body: 'A thank-you text, so reporting feels worth it.',
  },
];

export interface FieldReportReviewQueueProps {
  nonprofitId: string;
  enrolledWorkerCount?: number;
}

const FieldReportReviewQueue = ({
  nonprofitId,
  enrolledWorkerCount,
}: FieldReportReviewQueueProps) => {
  const [rows, setRows] = useState<FieldProposal[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error } = await fieldProposalReviewApi.listPending(nonprofitId);
    if (error) {
      setLoadError(error.message || 'Could not load field reports.');
      setRows(null);
      return;
    }
    setLoadError(null);
    const payload = (data ?? {}) as { proposals?: FieldProposal[] };
    setRows(Array.isArray(payload.proposals) ? payload.proposals : []);
  }, [nonprofitId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loadError !== null) {
    return (
      <SurfaceState
        state="error"
        title="Field reports could not be loaded"
        message={loadError}
        retry={() => void refresh()}
      />
    );
  }

  if (rows === null) {
    return <SurfaceState state="loading" shape="rows" lines={3} label="Loading field reports" />;
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '18px',
        minHeight: 0,
        alignItems: 'start',
        fontFamily: FONT,
      }}
    >
      <section aria-label="Field reports" style={SECTION_STYLE}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div style={KICKER_STYLE}>FIELD REPORTS · {rows.length} AWAITING A DECISION</div>
          <div style={{ fontSize: '12px', color: '#5f5745' }}>
            nothing enters a program record until a person decides
          </div>
        </div>

        {rows.length === 0 ? (
          enrolledWorkerCount === 0 ? (
            <SurfaceState
              state="not-connected"
              source="field reporting"
              icon={Radio}
              description="No field workers are set up to text updates in yet, so nothing can arrive here."
              connect={null}
            />
          ) : (
            <SurfaceState
              state="empty"
              title="No field reports waiting"
              icon={Radio}
              description="Updates texted in by your field team appear here for you to add to the program record."
            />
          )
        ) : (
          <div
            style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            data-testid="field-report-review-queue"
          >
            {rows.map((proposal) => (
              <FieldReportCard
                key={proposal.id}
                proposal={proposal}
                nonprofitId={nonprofitId}
                onDecided={() => void refresh()}
              />
            ))}
          </div>
        )}
      </section>

      <section aria-label="What accept does" style={SECTION_STYLE}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={KICKER_STYLE}>WHAT HAPPENS ON ACCEPT</div>
        </div>
        {WHAT_ACCEPT_DOES.map((item) => (
          <div key={item.title} style={ROW_BOX_STYLE}>
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: 600, color: '#1c1913' }}>
                {item.title}
              </div>
              <div style={{ fontSize: '12px', color: '#5f5745' }}>{item.body}</div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

export default FieldReportReviewQueue;
