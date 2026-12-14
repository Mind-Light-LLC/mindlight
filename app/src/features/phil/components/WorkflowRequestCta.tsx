import type { FC } from 'react';
import { openFlagIt } from '@features/flags';

export interface WorkflowRequestCtaProps {
  nonprofitId: string;
  conversationId?: string | null;
  promptHash: string;
  promptExcerpt: string;
}

export const WorkflowRequestCta: FC<WorkflowRequestCtaProps> = ({ promptExcerpt }) => {
  const onClick = () =>
    openFlagIt({ source: 'phil', suggestedLine: promptExcerpt, suggestedSeverity: 'idea' });

  return (
    <div style={{ marginTop: '0.5rem' }}>
      <p style={{ margin: '0 0 0.35rem', fontSize: '0.72rem' }}>
        Could a feature help? Tell us what Phil should do.
      </p>
      <button
        type="button"
        onClick={onClick}
        style={{
          padding: '0.45rem 0.9rem',
          fontSize: '0.72rem',
          fontWeight: 700,
          borderRadius: '999px',
          border: '1px solid rgba(212, 175, 55, 0.5)',
          background: 'rgba(212, 175, 55, 0.12)',
          color: 'var(--ml-color-text-primary, #6d5a1f)',
          cursor: 'pointer',
        }}
      >
        Suggest a feature
      </button>
    </div>
  );
};
