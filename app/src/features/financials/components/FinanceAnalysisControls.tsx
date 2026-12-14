import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { GlassButton, GlassPanel } from '@components/ui/glass';
import {
  isDefaultAnalysisLayout,
  moveAnalysisPanel,
  normalizeAnalysisLayout,
  orderedAnalysisPanels,
  resetAnalysisLayout,
  setAnalysisPanelVisible,
  type FinanceAnalysisLayout,
  type FinanceAnalysisPage,
  type FinanceAnalysisPanelDefinition,
  type FinanceAnalysisScope,
} from '../utils/optionalAnalysisModel';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import styles from './financeWorkspace.module.css';

export interface FinanceAnalysisControlsProps {
  page: FinanceAnalysisPage;
  panels: readonly FinanceAnalysisPanelDefinition[];
  layout: FinanceAnalysisLayout;
  onChange: (layout: FinanceAnalysisLayout) => void;
  corePanelIds: readonly string[];
  title?: string;
  description?: string;
  headingId?: string;
}

export function FinanceAnalysisControls({
  page,
  panels,
  layout,
  onChange,
  corePanelIds,
  title = 'Customize analysis',
  description = 'Choose which supporting analysis appears and its order. Required financial records stay fixed.',
  headingId,
}: FinanceAnalysisControlsProps): JSX.Element {
  const generatedId = React.useId();
  const resolvedHeadingId = headingId ?? `finance-analysis-${generatedId}`;
  const [announcement, setAnnouncement] = React.useState('');
  const sectionRef = React.useRef<HTMLElement>(null);
  const pendingMoveFocus = React.useRef<{
    panelId: string;
    direction: 'up' | 'down';
  } | null>(null);
  const scope = React.useMemo<FinanceAnalysisScope>(
    () => ({ page, panels, corePanelIds }),
    [corePanelIds, page, panels],
  );
  const normalized = normalizeAnalysisLayout(scope, layout);
  const orderedPanels = orderedAnalysisPanels(scope, normalized);
  const visibleIds = new Set(normalized.visibleIds);

  React.useLayoutEffect(() => {
    const pending = pendingMoveFocus.current;
    if (!pending) return;

    const index = normalized.orderedIds.indexOf(pending.panelId);
    const direction =
      (pending.direction === 'up' && index === 0) ||
      (pending.direction === 'down' && index === normalized.orderedIds.length - 1)
        ? pending.direction === 'up'
          ? 'down'
          : 'up'
        : pending.direction;
    const moveButtons = sectionRef.current?.querySelectorAll<HTMLButtonElement>(
      '[data-analysis-move="true"]',
    );
    const target = Array.from(moveButtons ?? []).find(
      (button) =>
        button.dataset.analysisPanel === pending.panelId &&
        button.dataset.analysisDirection === direction,
    );
    target?.focus();
    pendingMoveFocus.current = null;
  });

  const setVisible = (panel: FinanceAnalysisPanelDefinition, visible: boolean): void => {
    onChange(setAnalysisPanelVisible(scope, normalized, panel.id, visible));
    setAnnouncement(`${panel.label} is now ${visible ? 'shown' : 'hidden'}.`);
  };

  const move = (panel: FinanceAnalysisPanelDefinition, direction: 'up' | 'down'): void => {
    pendingMoveFocus.current = { panelId: panel.id, direction };
    onChange(moveAnalysisPanel(scope, normalized, panel.id, direction));
    setAnnouncement(`${panel.label} moved ${direction}.`);
  };

  const reset = (): void => {
    onChange(resetAnalysisLayout(scope));
    setAnnouncement('Optional analysis reset to the default view.');
  };

  return (
    <section
      ref={sectionRef}
      className={styles.analysisSection}
      aria-labelledby={resolvedHeadingId}
    >
      <GlassPanel className={styles.analysisPanel} padding="0">
        <div className={styles.analysisHeadingRow}>
          <div>
            <h3 id={resolvedHeadingId} className={styles.analysisTitle}>
              {title}
            </h3>
            <p className={styles.analysisDescription}>{description}</p>
          </div>
          <GlassButton
            tone="clear"
            size="sm"
            className={styles.resetButton}
            disabled={isDefaultAnalysisLayout(scope, normalized)}
            onClick={reset}
          >
            Reset
          </GlassButton>
        </div>
        <ol className={styles.analysisList}>
          {orderedPanels.map((panel, index) => {
            const visible = visibleIds.has(panel.id);
            return (
              <li key={panel.id} className={styles.analysisItem}>
                <div className={styles.analysisCopy}>
                  <span className={styles.analysisLabel}>{panel.label}</span>
                  <span className={styles.analysisItemDescription}>{panel.description}</span>
                </div>
                <div className={styles.analysisActions}>
                  <GlassButton
                    tone={visible ? 'accent' : 'clear'}
                    accentHex={FINANCIAL_TAB_ACCENT}
                    size="sm"
                    className={styles.visibilityButton}
                    aria-label={`${visible ? 'Hide' : 'Show'} ${panel.label}`}
                    aria-pressed={visible}
                    onClick={() => setVisible(panel, !visible)}
                  >
                    {visible ? 'Shown' : 'Hidden'}
                  </GlassButton>
                  <GlassButton
                    tone="clear"
                    size="sm"
                    className={styles.moveButton}
                    aria-label={`Move ${panel.label} up`}
                    data-analysis-move="true"
                    data-analysis-panel={panel.id}
                    data-analysis-direction="up"
                    disabled={index === 0}
                    onClick={() => move(panel, 'up')}
                  >
                    <ArrowUp aria-hidden="true" size={16} strokeWidth={2} />
                  </GlassButton>
                  <GlassButton
                    tone="clear"
                    size="sm"
                    className={styles.moveButton}
                    aria-label={`Move ${panel.label} down`}
                    data-analysis-move="true"
                    data-analysis-panel={panel.id}
                    data-analysis-direction="down"
                    disabled={index === orderedPanels.length - 1}
                    onClick={() => move(panel, 'down')}
                  >
                    <ArrowDown aria-hidden="true" size={16} strokeWidth={2} />
                  </GlassButton>
                </div>
              </li>
            );
          })}
        </ol>
        <p className={styles.liveRegion} role="status" aria-live="polite">
          {announcement}
        </p>
      </GlassPanel>
    </section>
  );
}
