/**
 * The stencils that lead with one figure: figure (a number, a chip and a line), goal (a
 * ring against a target) and setup (a card whose job is to start something). A figure is
 * already a total, so a summary face draws the same; the model hook keeps names out of
 * its line at summary.
 */
import { Check, Circle } from 'lucide-react';
import { V8Ring } from '../v8Parts';
import {
  StencilButton,
  StencilHeadline,
  StencilLine,
  StencilShell,
  StencilStart,
} from './stencilParts';
import type {
  FigureModel,
  GoalModel,
  SetupModel,
  StencilDetailRow,
  StencilProps,
} from './stencilTypes';
import faces from './stencilFaces.module.css';

function DetailFactList({ rows }: { rows: readonly StencilDetailRow[] }) {
  return (
    <dl className={faces.detailList}>
      {rows.map((row) => (
        <div key={row.label} className={faces.detailRow}>
          <dt className={faces.detailLabel}>{row.label}</dt>
          <dd className={faces.detailValue}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** figure: one number, its unit, one status chip and one line. */
export function FigureStencil({ model, view, open }: StencilProps<FigureModel>) {
  const showDetails = view.size.rowSpan > 1 && Boolean(model.details?.length);
  return (
    <StencilShell
      kind="figure"
      view={view}
      head={
        <>
          <StencilHeadline
            value={model.value}
            status={model.status}
            large={view.sizeClass === 'large'}
          />
          <StencilLine>{model.line}</StencilLine>
        </>
      }
      body={showDetails && model.details ? <DetailFactList rows={model.details} /> : undefined}
      foot={<StencilButton action={model.action} open={open} />}
    />
  );
}

/** goal: a ring of progress against a target, with the number and the target beside it. */
export function GoalStencil({ model, view, open }: StencilProps<GoalModel>) {
  const shown = Math.max(0, Math.round(model.pct));
  const clamped = Math.max(0, Math.min(100, shown));
  const remainingPct = Math.max(0, 100 - shown);
  const twoRows = view.size.rowSpan > 1;
  const rows: readonly StencilDetailRow[] = model.details?.length
    ? model.details
    : [
        { label: 'Progress', value: `${shown}% complete` },
        {
          label: remainingPct > 0 ? 'Remaining' : 'Over target',
          value: remainingPct > 0 ? `${remainingPct}% to goal` : `+${shown - 100}%`,
        },
      ];

  return (
    <StencilShell
      kind="goal"
      view={view}
      head={
        <div className={faces.goal} data-size={view.sizeClass}>
          <span className={faces.ring} role="img" aria-label={`${shown}% of the target`}>
            <V8Ring v={clamped} />
            <span className={faces.ringPct} aria-hidden="true">
              {shown}%
            </span>
          </span>
          <div className={faces.goalText}>
            <StencilHeadline value={model.value} status={model.status} />
            <p className={faces.target}>{model.target}</p>
            {model.line && view.sizeClass !== '1x1' ? (
              <StencilLine>{model.line}</StencilLine>
            ) : null}
          </div>
        </div>
      }
      body={
        twoRows ? (
          <div className={faces.goalBody} data-testid="goal-tall-breakdown">
            <div className={faces.goalTrack} aria-hidden="true">
              <span className={faces.goalFill} style={{ width: `${clamped}%` }} />
            </div>
            <DetailFactList rows={rows} />
          </div>
        ) : undefined
      }
      foot={<StencilButton action={model.action} open={open} />}
    />
  );
}

/**
 * setup: a dashed well that says what starting does, and the card's one solid button.
 * It is the whole face at every size, so the button shows even on a 1x1 card, where the
 * well keeps its title and leaves the longer message to the pop-up.
 */
export function SetupStencil({ model, view, open }: StencilProps<SetupModel>) {
  const steps = view.size.rowSpan > 1 ? (model.steps ?? []) : [];
  return (
    <StencilShell
      kind="setup"
      view={view}
      stack
      body={
        <div className={faces.well} data-size={view.sizeClass}>
          <h3 className={faces.setupTitle}>{model.title}</h3>
          {view.sizeClass === '1x1' ? null : <StencilLine>{model.message}</StencilLine>}
          {steps.length ? (
            <ul className={faces.steps}>
              {steps.map((step) => (
                <li key={step.label} className={faces.step} data-done={step.done || undefined}>
                  {step.done ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Circle size={14} aria-hidden="true" />
                  )}
                  <span className="sr-only">{step.done ? 'Done: ' : 'To do: '}</span>
                  {step.label}
                </li>
              ))}
            </ul>
          ) : null}
          <span className={faces.wellFoot}>
            <StencilStart label={model.start.label} run={model.start.run} live={Boolean(open)} />
          </span>
        </div>
      }
    />
  );
}
