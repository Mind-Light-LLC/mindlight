/**
 * The stencils that lay work out over stages or time: pipeline (a strip of stage shares
 * and a tile per stage), calendar (a week strip and dated rows) and checklist (progress
 * and the items left). A stage opens the pop-up at that stage, a day at that day, and a
 * row at its item. A summary face keeps the counts and drops the names.
 */
import { Ban, CheckCircle2, Circle, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { V8Strip } from '../v8Parts';
import { SERIES_COLORS } from './chartStencil';
import { countText, rowCapacity } from './stencilLayout';
import {
  StencilButton,
  StencilChip,
  StencilFigure,
  StencilLine,
  StencilList,
  StencilRow,
  StencilShell,
  StencilTile,
  StencilTime,
  StencilZero,
  SUMMARY_LINE,
} from './stencilParts';
import type {
  CalendarModel,
  ChecklistModel,
  ChecklistState,
  PipelineModel,
  StencilOpen,
  StencilProps,
} from './stencilTypes';
import faces from './stencilFaces.module.css';
import styles from './stencils.module.css';

/** pipeline: the strip of stage shares, then a tile per stage that opens that stage. */
export function PipelineStencil({ model, view, open }: StencilProps<PipelineModel>) {
  const live = view.visibility === 'summary' ? undefined : open;
  const total = model.stages.reduce((sum, stage) => sum + stage.count, 0);
  const cols = view.size.colSpan > 2 ? 6 : view.size.colSpan > 1 ? 4 : 2;
  const shown = model.stages.slice(0, cols * (view.size.rowSpan > 1 ? 2 : 1));
  return (
    <StencilShell
      kind="pipeline"
      view={view}
      stack
      head={
        <>
          <V8Strip
            parts={model.stages.map(
              (stage, idx) => [stage.count, SERIES_COLORS[idx % SERIES_COLORS.length]] as const,
            )}
          />
          {view.sizeClass === '1x1' ? null : <StencilLine>{model.line}</StencilLine>}
        </>
      }
      body={
        total === 0 ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : (
          <ul className={faces.stages} data-cols={cols} aria-label={model.line}>
            {shown.map((stage, idx) => {
              const inner = (
                <>
                  <span className={faces.stageCount}>{countText(stage.count)}</span>
                  <span className={faces.stageLabel}>
                    <span className={faces.swatch} data-series={idx % 5} aria-hidden="true" />
                    {stage.label}
                  </span>
                  {stage.amount ? <span className={faces.stageAmount}>{stage.amount}</span> : null}
                </>
              );
              return (
                <li key={stage.id}>
                  {live ? (
                    <button
                      type="button"
                      className={faces.stage}
                      onClick={() => live({ category: stage.id })}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className={faces.stage}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      }
      foot={<StencilButton action={model.action} open={open} />}
    />
  );
}

function WeekDay(props: {
  readonly day: CalendarModel['week'][number];
  readonly open?: StencilOpen;
}) {
  const { day, open } = props;
  const inner = (
    <>
      <span className={faces.weekday}>{day.weekday}</span>
      <span className={faces.dayNum}>{day.day}</span>
      <span className={faces.dot} data-none={day.count === 0 || undefined} aria-hidden="true" />
      <span className="sr-only">
        {`, ${day.count === 0 ? 'nothing' : countText(day.count)} ${day.count === 1 ? 'item' : 'items'}`}
      </span>
    </>
  );
  const today = day.today ? 'true' : undefined;
  return open && day.count > 0 ? (
    <button
      type="button"
      className={faces.day}
      data-today={today}
      onClick={() => open({ period: day.date })}
    >
      {inner}
    </button>
  ) : (
    <span className={faces.day} data-today={today}>
      {inner}
    </span>
  );
}

/** The week strip's height (50) and gap (8), which the rows under it do not get. */
const WEEK_HEIGHT = 58;

/** calendar: this week as seven days, then the dated rows, soonest first. */
export function CalendarStencil({ model, view, icon, open }: StencilProps<CalendarModel>) {
  const summary = view.visibility === 'summary';
  const live = summary ? undefined : open;
  const thisWeek = model.week.reduce((sum, day) => sum + day.count, 0);
  return (
    <StencilShell
      kind="calendar"
      view={view}
      stack
      head={
        <div className={faces.week} role="group" aria-label="This week">
          {model.week.map((day) => (
            // A phone's day is narrower than a 44px target, so there the rows open instead.
            <WeekDay key={day.date} day={day} open={view.phone ? undefined : live} />
          ))}
        </div>
      }
      body={
        summary ? (
          <StencilLine>{`${countText(thisWeek)} this week. ${SUMMARY_LINE}`}</StencilLine>
        ) : model.entries.length === 0 ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : (
          <StencilList label="Coming up">
            {model.entries.slice(0, rowCapacity(view, WEEK_HEIGHT, false)).map((entry) => (
              <StencilRow
                key={entry.id}
                title={entry.title}
                detail={entry.detail}
                lead={<StencilTile icon={icon} />}
                trail={<StencilTime at={entry.date}>{entry.when}</StencilTime>}
                target={{ item: entry.id, period: entry.date }}
                open={live}
              />
            ))}
          </StencilList>
        )
      }
      foot={<StencilButton action={model.action} open={open} />}
    />
  );
}

const STATE_ICON: Record<ChecklistState, LucideIcon> = {
  done: CheckCircle2,
  due: Clock,
  todo: Circle,
  blocked: Ban,
};
const STATE_WORD: Record<ChecklistState, string> = {
  done: 'Done',
  due: 'Due',
  todo: 'To do',
  blocked: 'Blocked',
};
/** Blocked first, then due, then to do; done last. */
const STATE_ORDER: Record<ChecklistState, number> = { blocked: 0, due: 1, todo: 2, done: 3 };

/** The progress line and bar, and the gap after them. */
const PROGRESS_HEIGHT = 16;

/** checklist: how much is done, then the items left, blocked and due first. */
export function ChecklistStencil({ model, view, open }: StencilProps<ChecklistModel>) {
  const summary = view.visibility === 'summary';
  const said = `${countText(model.done)} of ${countText(model.total)} done`;
  const items = [...model.items].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  return (
    <StencilShell
      kind="checklist"
      view={view}
      head={
        <>
          <StencilFigure
            value={{
              display: countText(model.done),
              unit: `of ${countText(model.total)} done`,
              zero: model.done === 0,
            }}
            large={view.sizeClass === 'large'}
          />
          <progress
            className={faces.progress}
            value={model.done}
            max={Math.max(1, model.total)}
            aria-label={said}
          />
        </>
      }
      body={
        model.total === 0 ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : summary ? (
          <StencilLine>{SUMMARY_LINE}</StencilLine>
        ) : (
          <StencilList label={said}>
            {items.slice(0, rowCapacity(view, PROGRESS_HEIGHT)).map((item) => {
              const Icon = STATE_ICON[item.state];
              return (
                <StencilRow
                  key={item.id}
                  title={item.title}
                  detail={item.detail}
                  spoken={STATE_WORD[item.state]}
                  lead={
                    <span className={faces.state} data-state={item.state}>
                      <Icon size={16} />
                    </span>
                  }
                  trail={
                    item.status ? (
                      <StencilChip status={item.status} />
                    ) : item.due ? (
                      <span className={styles.time}>{item.due}</span>
                    ) : undefined
                  }
                  target={{ item: item.id }}
                  open={open}
                />
              );
            })}
          </StencilList>
        )
      }
      foot={summary ? undefined : <StencilButton action={model.action} open={open} />}
    />
  );
}
