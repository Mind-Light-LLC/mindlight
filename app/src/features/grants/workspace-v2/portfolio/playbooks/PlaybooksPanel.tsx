import { useId, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NotebookPen } from 'lucide-react';
import { listActiveGrantPlaybooks, type PhilGrantPlaybookRow } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { queryKeys } from '@lib/queryKeys';
import { EmptyState, GlassButton, SkeletonCard } from '@components/ui/glass';
import {
  GRANTS_ACCENT,
  GRANT_WORKSPACE_TOKENS as T,
  grantsGlass,
} from '../../grantWorkspaceTokens';
import PlaybookCard from './PlaybookCard';
import { FUNDER_TYPE_PLAYBOOKS, STANDING_GRANT_RULES } from './grantGuideModel';
import styles from './grantGuide.module.css';

export interface PlaybooksPanelProps {
  nonprofitId?: string | null;
}

const panelStyle: CSSProperties & Record<'--grant-guide-accent' | '--grant-guide-serif', string> = {
  fontFamily: T.font,
  '--grant-guide-accent': GRANTS_ACCENT,
  '--grant-guide-serif': T.serif,
};

export default function PlaybooksPanel({ nonprofitId }: PlaybooksPanelProps) {
  const orgId = (nonprofitId ?? '').trim() || undefined;
  const selectorId = useId();
  const [selectedId, setSelectedId] = useState<string>();
  const playbooksQuery = useQuery({
    queryKey: queryKeys.grants.playbooks(orgId),
    staleTime: 1000 * 60 * 5,
    queryFn: (): Promise<PhilGrantPlaybookRow[]> => listActiveGrantPlaybooks(),
  });
  const playbooks = playbooksQuery.data ?? [];
  const selected = playbooks.find((item) => item.id === selectedId) ?? playbooks[0];
  const surface = grantsGlass('surface');

  return (
    <section
      data-testid="playbooks-panel"
      aria-label="Grant Guide"
      className={styles.panel}
      style={panelStyle}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <section
          aria-label="Standing rules"
          style={{
            ...surface,
            borderRadius: '0.9rem',
            padding: '1.1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '0.5rem',
              paddingBottom: '0.55rem',
              borderBottom: `1px solid ${T.borderSubtle}`,
            }}
          >
            <span className={styles.eyebrow}>Grant Guide · Reminders, not saved rules</span>
            <span style={{ fontSize: '0.76rem', color: T.muted }}>
              Phil does not treat these as this organization&apos;s policy
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {STANDING_GRANT_RULES.map((rule, index) => (
              <div
                key={rule.id}
                style={{
                  paddingBottom: index < STANDING_GRANT_RULES.length - 1 ? '0.65rem' : 0,
                  borderBottom:
                    index < STANDING_GRANT_RULES.length - 1
                      ? `1px solid ${T.borderSubtle}`
                      : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.2rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '0.5rem',
                  }}
                >
                  <strong style={{ fontSize: '0.88rem', color: T.ink }}>{rule.title}</strong>
                  {'badge' in rule && rule.badge ? (
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: T.gold,
                      }}
                    >
                      {rule.badge}
                    </span>
                  ) : null}
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: T.muted, lineHeight: 1.5 }}>
                  {rule.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-label="Funder playbooks"
          style={{
            ...surface,
            borderRadius: '0.9rem',
            padding: '1.1rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '0.5rem',
              paddingBottom: '0.55rem',
              borderBottom: `1px solid ${T.borderSubtle}`,
            }}
          >
            <span className={styles.eyebrow}>Playbooks</span>
            <span style={{ fontSize: '0.76rem', color: T.muted }}>No funder playbook is saved</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {FUNDER_TYPE_PLAYBOOKS.map((item) => (
              <div
                key={item.id}
                style={{
                  paddingBottom: '0.65rem',
                  borderBottom: `1px solid ${T.borderSubtle}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.2rem',
                }}
              >
                <strong style={{ fontSize: '0.88rem', color: T.ink }}>{item.title}</strong>
                <p style={{ margin: 0, fontSize: '0.8rem', color: T.muted, lineHeight: 1.5 }}>
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <header className={styles.introHeader}>
        <div>
          <p className={styles.eyebrow}>Published guidance · Mind Light</p>
          <h2 style={{ fontFamily: T.serif }}>Grant Guide</h2>
          <p className={styles.subtitle}>
            Six questions to shape a stronger application. Start wherever you need help.
          </p>
        </div>
        {playbooks.length > 1 && (
          <div className={styles.selectorLabel}>
            <label htmlFor={selectorId}>Guidance source</label>
            <CustomSelect
              id={selectorId}
              aria-label="Guidance source"
              value={selected?.id}
              onChange={(event) => setSelectedId(event.target.value)}
              options={playbooks.map((item) => ({ value: item.id, label: item.title }))}
              style={{ maxWidth: '100%', minHeight: 44 }}
            />
          </div>
        )}
      </header>

      {playbooksQuery.isError && (
        <div role="alert" className={styles.alert}>
          <span>
            {selected
              ? 'Guidance could not refresh. Showing the last loaded version.'
              : 'The grant guidance could not load.'}
          </span>
          <GlassButton
            tone="clear"
            size="sm"
            style={{ minHeight: 44 }}
            disabled={playbooksQuery.isFetching}
            onClick={() => void playbooksQuery.refetch()}
          >
            {playbooksQuery.isFetching ? 'Trying again…' : 'Try again'}
          </GlassButton>
        </div>
      )}
      {playbooksQuery.isLoading && (
        <SkeletonCard
          lines={5}
          aria-label="Loading the grant guidance"
          data-testid="playbooks-skeleton"
        />
      )}
      {!playbooksQuery.isLoading && !playbooksQuery.isError && !selected && (
        <EmptyState
          icon={NotebookPen}
          surface="light"
          size="sm"
          title="No guidance published yet"
          description="Mind Light’s grant guidance will appear here when it is published. Your applications and saved answers are still available in their tabs."
        />
      )}
      {selected && <PlaybookCard key={`${selected.id}:${selected.version}`} playbook={selected} />}
    </section>
  );
}
