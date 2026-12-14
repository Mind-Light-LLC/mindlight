import { Send } from 'lucide-react';
import type { PhoneQuestionnaireWorkItem } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { FONT } from './constants';

/** Preview cap inside the Promote subtab dispatch card; hidden dispatches are counted below with a link to Approvals. */
const RECENT_WORK_ITEM_PREVIEW_CAP = 4;

interface PhoneQuestionnaireWorkItemListProps {
  loading: boolean;
  workItems: PhoneQuestionnaireWorkItem[];
  canApprove: boolean;
  approvingId: string | null;
  onApprove: (workItemId: string) => void;
}

export const PhoneQuestionnaireWorkItemList = ({
  loading,
  workItems,
  canApprove,
  approvingId,
  onApprove,
}: PhoneQuestionnaireWorkItemListProps) => {
  if (loading) {
    return (
      <SurfaceState
        state="loading"
        shape="rows"
        lines={2}
        label="Loading staged phone questionnaires"
      />
    );
  }

  if (workItems.length === 0) {
    return (
      <SurfaceState
        state="empty"
        size="card"
        title="No phone questionnaire dispatches staged yet."
        description="Stage a questionnaire above to review and approve sending Question 1."
      />
    );
  }

  const hiddenCount = Math.max(0, workItems.length - RECENT_WORK_ITEM_PREVIEW_CAP);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {workItems.slice(0, RECENT_WORK_ITEM_PREVIEW_CAP).map((item) => {
        const pending = item.status === 'pending_approval';
        return (
          <div
            key={item.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
              padding: '0.75rem 0.9rem',
              borderRadius: '10px',
              border: '1px solid rgba(0,0,0,0.06)',
              background: 'rgba(0,0,0,0.02)',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary, #1a1a1a)',
                }}
              >
                {item.title}
              </div>
              <div
                style={{
                  fontSize: '0.74rem',
                  color: 'var(--ml-color-text-muted, #666)',
                  marginTop: '0.15rem',
                }}
              >
                {item.resolution_note || `Status: ${item.status}`}
              </div>
            </div>
            {pending && canApprove && (
              <button
                type="button"
                disabled={approvingId === item.id}
                onClick={() => onApprove(item.id)}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'var(--ml-color-success, #10b981)',
                  color: '#fff',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontFamily: FONT,
                }}
              >
                <Send size={13} />
                {approvingId === item.id ? 'Sending...' : 'Approve & Send Q1'}
              </button>
            )}
          </div>
        );
      })}
      {hiddenCount > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #666)',
            paddingTop: '0.25rem',
          }}
        >
          <span>+{hiddenCount} older staged dispatches</span>
          <a
            href="/dashboard?tab=auditing"
            style={{
              color: 'var(--ml-accent-volunteers, #7c3aed)',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            View all in Auditing
          </a>
        </div>
      )}
    </div>
  );
};
