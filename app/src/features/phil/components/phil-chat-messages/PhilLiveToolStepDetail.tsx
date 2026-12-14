import React from 'react';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { philLiveToolStepText } from '../../hooks/philLiveToolStepLabels';
import { toolClassMeta, ToolClassIcon } from './philLiveToolClassMeta';
import { formatStepSeconds } from './philStepsFoldSummary';

/**
 * Expanded detail for one step row, shown when the row is tapped. Sits inside
 * the row's group under the label, so it carries no box of its own (Phil 3.5:
 * group, don't frame). Renders the read / action / skill class (icon plus text),
 * the step's words, Phil's short rationale when the stream sent one, and the
 * outcome with its measured time. No state, no fetch.
 *
 * The class is conveyed by icon AND text, not colour alone (WCAG). No `any`.
 */

export interface PhilLiveToolStepDetailProps {
  step: PhilLiveToolStep;
  'data-testid'?: string;
}

function outcomeLine(step: PhilLiveToolStep): string {
  if (step.status !== 'done') return 'Still working';
  const duration = formatStepSeconds(step.durationMs);
  const base = step.ok === false ? 'Failed' : 'Finished';
  return duration ? `${base} in ${duration}` : base;
}

const lineStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  lineHeight: 1.45,
  color: 'var(--ml-color-text-muted)',
};

export function PhilLiveToolStepDetail({
  step,
  'data-testid': testId = 'phil-live-tool-detail',
}: PhilLiveToolStepDetailProps) {
  const meta = toolClassMeta(step.toolClass);

  return (
    <div
      data-testid={testId}
      data-tool-class={step.toolClass}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}
    >
      <span
        style={{
          ...lineStyle,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          fontWeight: 600,
        }}
      >
        <ToolClassIcon toolClass={step.toolClass} />
        <span data-testid="phil-live-tool-detail-class">{meta.label}</span>
        <span aria-hidden>{'·'}</span>
        <span>{philLiveToolStepText(step)}</span>
      </span>
      {step.reasoning ? <span style={lineStyle}>{step.reasoning}</span> : null}
      <span
        data-testid="phil-live-tool-detail-outcome"
        style={{ ...lineStyle, fontVariantNumeric: 'tabular-nums' }}
      >
        {outcomeLine(step)}
      </span>
    </div>
  );
}
