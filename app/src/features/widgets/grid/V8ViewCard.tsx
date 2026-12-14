/**
 * Renders any custom Phil view card (`ViewRenderDescriptor`) using native v8
 * chart faces across all 9 marks, plus an explicit review confirmation bar when
 * a newly proposed draft awaits operator approval before persistence.
 */
import { BarChart3, Lock, type LucideIcon } from 'lucide-react';
import type { CardVisibility } from './cardVisibility';
import type { CardModule } from './cardModule';
import { cardSize, defineCard, type CardSpec } from './cardSizes';
import { philCantShowState } from './emptyDoor';
import type { CardGroup, CardPage } from './gridTypes';
import { V8Area, V8Bars, V8Battery, V8Legend, V8Sankey } from './v8Charts';
import { V8Donut, V8Funnel, V8Gantt } from './v8ExtraCharts';
import { renderV8Cell } from './v8ListParts';
import { V8Head, V8Meters, V8Pill, V8Sub, V8Table, V8TitleStat } from './v8Parts';
import {
  datasetCardGroup,
  evaluateViewDescriptor,
  type EvaluatedMarkModel,
  type EvaluatedViewModel,
} from './viewEvaluator';
import type { V8ViewActionHandler } from './viewFaceModel';
import type {
  ViewMarkKind,
  ViewRenderDescriptor,
  ViewerScopeKind,
  WorkspaceViewDataSnapshot,
} from './viewNormalize';
import { registerDynamicCardFace } from './customFaceRegistry';
import { datasetValueContract } from './widgetValueContract';
import styles from './v8ViewCard.module.css';

export interface V8ViewCardProps {
  descriptor: ViewRenderDescriptor;
  visibility: Exclude<CardVisibility, 'hidden'>;
  snapshot?: Partial<WorkspaceViewDataSnapshot>;
  model?: EvaluatedViewModel;
  onAction?: V8ViewActionHandler;
  draft?: boolean;
  onConfirmSave?: () => void;
  onDiscardDraft?: () => void;
}

function renderMarkBody(model: EvaluatedMarkModel, onAction?: V8ViewActionHandler) {
  switch (model.mark) {
    case 'gantt':
      return <V8Gantt lanes={model.lanes} axis={model.axis} todayPct={model.todayPct} />;
    case 'bars':
      return (
        <>
          <V8Bars d={model.bars} ax />
          <V8Legend
            d={model.bars}
            channels={model.bars.channels}
            items={model.legend ?? model.bars.legend}
          />
        </>
      );
    case 'rings':
      return <V8Donut rings={model.rings} pace={model.pace} paceRow={model.paceRow} />;
    case 'sankey': {
      const src: [string, number][] = [];
      const dst: [string, number][] = [];
      const a: [number, number, number][] = [];
      const b: [number, number, number][] = [];
      const colors: Record<string, string> = {};
      let sum = 0;
      model.flows.forEach((fl, i) => {
        sum += fl.share;
        src.push([fl.label, fl.share]);
        dst.push([`${fl.label} (${fl.amountLabel})`, fl.share]);
        a.push([i, 0, fl.share]);
        b.push([0, i, fl.share]);
        colors[fl.label] = `var(--wg-s${(i % 4) + 1})`;
      });
      return <V8Sankey f={{ src, mid: [['Total', Math.max(0.01, sum)]], dst, a, b, colors }} />;
    }
    case 'funnel':
      return <V8Funnel stages={model.stages} />;
    case 'battery':
      return (
        <>
          <V8Battery months={model.months} exact={model.exact} label={model.label} />
          {model.monthlyBurnLabel ? <V8Sub>{model.monthlyBurnLabel}</V8Sub> : null}
        </>
      );
    case 'area':
      return <V8Area v={model.points} ax={model.axis} gd />;
    case 'meters':
      return (
        <V8Meters
          rows={model.items.map((i) => [i.label, i.pct, 100, i.valueLabel, i.valueText] as const)}
          notes
          tight
          pace={model.pace}
        />
      );
    default: {
      const t = model.mark === 'table' ? model : null;
      return (
        <V8Table
          tpl={t?.tpl ?? (t?.columns.length === 2 ? '1fr auto' : '1.4fr 1fr auto')}
          head={t?.columns ?? []}
          rows={t?.rows.map((r) => r.cells.map((cell) => renderV8Cell(cell, onAction, r.id))) ?? []}
          align={t?.align}
          hideHead={t?.hideHead}
          max={t?.max ?? 5}
          more={t?.more}
        />
      );
    }
  }
}

export function V8ViewCard({
  descriptor,
  visibility,
  snapshot,
  model,
  onAction,
  draft = false,
  onConfirmSave,
  onDiscardDraft,
}: V8ViewCardProps) {
  const evaluated = model ?? evaluateViewDescriptor(descriptor, visibility, snapshot);
  const contract = datasetValueContract(descriptor.dataset);
  const pill = evaluated.headPill ? (
    <V8Pill
      tone={evaluated.headPill.tone}
      icon={evaluated.headPill.icon === 'lock' ? <Lock size={12} /> : undefined}
    >
      {evaluated.headPill.label}
    </V8Pill>
  ) : visibility === 'summary' ? (
    <V8Pill>Summary</V8Pill>
  ) : null;

  return (
    <div className={styles.viewRoot} data-testid={`v8-view-card-${descriptor.mark}`}>
      {draft ? (
        <div className={styles.reviewBar} role="region" aria-label="Review draft card">
          <span className={styles.reviewCopy}>Review Phil&apos;s draft before saving</span>
          <span className={styles.reviewCopy}>
            Target: {contract.outcomeMetric.benchmark.label}
          </span>
          <div className={styles.reviewActions}>
            {onDiscardDraft ? (
              <button type="button" className={styles.ghostBtn} onClick={onDiscardDraft}>
                Discard
              </button>
            ) : null}
            {onConfirmSave ? (
              <button type="button" className={styles.primaryBtn} onClick={onConfirmSave}>
                Save card
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <V8Head>
        <div>
          <V8TitleStat unit={evaluated.headlineUnit}>{evaluated.headlineValue}</V8TitleStat>
          {evaluated.headlineSub ? <V8Sub>{evaluated.headlineSub}</V8Sub> : null}
        </div>
        {pill}
      </V8Head>

      {evaluated.empty ? (
        evaluated.headlineSub ? (
          <V8Sub>{evaluated.headlineSub}</V8Sub>
        ) : null
      ) : (
        <>
          {renderMarkBody(evaluated.markModel, onAction)}
          {evaluated.note ? <V8Sub>{evaluated.note}</V8Sub> : null}
        </>
      )}

      <footer className={styles.groundedFoot}>{evaluated.groundedFooter}</footer>
    </div>
  );
}

export interface CustomViewCardModuleConfig {
  key: string;
  page: CardPage;
  descriptor: ViewRenderDescriptor;
  snapshot?: Partial<WorkspaceViewDataSnapshot>;
  model?: EvaluatedViewModel;
  onAction?: V8ViewActionHandler;
  icon?: LucideIcon;
  group?: CardGroup;
  hasSummaryFace?: boolean;
  popupSource?: string;
  viewerScope: ViewerScopeKind;
  sharedPublicly: boolean;
  canLead: boolean;
  orgVerified: boolean;
  draft?: boolean;
  onConfirmSave?: () => void;
  onDiscardDraft?: () => void;
  sizeSpec?: CardSpec['size'];
  onChangeMark?: (mark: ViewMarkKind) => void;
  onChangeViewerScope?: (scope: ViewerScopeKind) => void;
  onToggleShare?: (shared: boolean) => void;
}

export function createCustomViewCardModule(cfg: CustomViewCardModuleConfig): CardModule {
  const defaultCols = cfg.descriptor.span === 'wide' || cfg.descriptor.mark === 'gantt' ? 3 : 2;
  const card = defineCard({
    key: cfg.key,
    title: cfg.descriptor.title,
    page: cfg.page,
    group: cfg.group ?? datasetCardGroup(cfg.descriptor.dataset),
    hasSummaryFace: cfg.hasSummaryFace ?? true,
    size: cfg.sizeSpec ?? {
      min: cardSize(1, 1),
      max: cardSize(4, 3),
      defaultSize: cardSize(defaultCols, 2),
    },
  });

  return {
    card,
    icon: cfg.icon ?? BarChart3,
    popup: {
      size: 'wide',
      sentence:
        cfg.descriptor.summary ??
        (cfg.draft
          ? `Draft ${cfg.descriptor.mark} view for this page.`
          : `Custom ${cfg.descriptor.mark} view built with Phil.`),
      ...(cfg.popupSource ? { source: cfg.popupSource } : {}),
    },
    useCardState: () => {
      const cs = cfg.model?.cannotShow;
      if (!cs) return { status: 'ready' };
      return philCantShowState({
        message: cs.message,
        primary: {
          label: cs.primary.label,
          onClick: () => cfg.onAction?.(cs.primary.actionId),
        },
        secondary: cs.secondary
          ? {
              label: cs.secondary.label,
              onClick: () => cfg.onAction?.(cs.secondary!.actionId),
            }
          : undefined,
        footnote: cs.footnote,
      });
    },
    stencil: registerDynamicCardFace(
      {
        kind: 'figure',
        useModel: (view) => {
          const evaluated =
            cfg.model ?? evaluateViewDescriptor(cfg.descriptor, view.visibility, cfg.snapshot);
          return {
            value: { display: evaluated.headlineValue, unit: evaluated.headlineUnit },
            status: evaluated.headPill
              ? {
                  label: evaluated.headPill.label,
                  tone:
                    evaluated.headPill.tone === 'accent'
                      ? ('ok' as const)
                      : evaluated.headPill.tone,
                }
              : view.visibility === 'summary'
                ? { label: 'Summary', tone: 'quiet' as const }
                : undefined,
            line: evaluated.note || evaluated.headlineSub || evaluated.groundedFooter,
          };
        },
      },
      {
        kind: 'view',
        props: {
          descriptor: cfg.descriptor,
          snapshot: cfg.snapshot,
          model: cfg.model,
          onAction: cfg.onAction,
          draft: cfg.draft,
          onConfirmSave: cfg.onConfirmSave,
          onDiscardDraft: cfg.onDiscardDraft,
        },
      },
    ),
    expanded: {
      kind: 'dossier-split',
      shape: 'wide',
      useModel: (ctx) => {
        const evaluated =
          cfg.model ?? evaluateViewDescriptor(cfg.descriptor, ctx.visibility, cfg.snapshot);
        const rows =
          evaluated.markModel.mark === 'table'
            ? evaluated.markModel.rows.map((r) => ({
                id: r.id,
                title: typeof r.cells[0] === 'string' ? r.cells[0] : r.id,
                sub: typeof r.cells[1] === 'string' ? r.cells[1] : '',
                badge: typeof r.cells[2] === 'string' ? r.cells[2] : cfg.descriptor.mark,
              }))
            : [
                {
                  id: cfg.key,
                  title: cfg.descriptor.title,
                  sub: evaluated.headlineSub || evaluated.groundedFooter,
                  badge: evaluated.headlineValue,
                },
              ];
        const headerActions = [
          ...(cfg.draft && cfg.onConfirmSave
            ? [{ id: 'save-draft', label: 'Save card', tone: 'primary' as const }]
            : []),
          ...(cfg.draft && cfg.onDiscardDraft
            ? [{ id: 'discard-draft', label: 'Discard', tone: 'outline' as const }]
            : []),
        ];
        return {
          headline: evaluated.headlineValue,
          statusPill: evaluated.headPill?.label,
          headerActions,
          listTitle: cfg.descriptor.title,
          items: rows,
          selectedId: rows[0]?.id ?? null,
          detail: {
            eyebrow: evaluated.groundedFooter,
            title: cfg.descriptor.title,
            subtitle: evaluated.note || evaluated.headlineSub || cfg.descriptor.summary || '',
            pairs: [
              {
                label: 'Headline',
                value: `${evaluated.headlineValue} ${evaluated.headlineUnit ?? ''}`.trim(),
              },
              { label: 'Mark', value: cfg.descriptor.mark },
              { label: 'Audience', value: cfg.viewerScope },
            ],
            actions: [],
          },
          handlers: {
            onAction: (ev) => {
              if (ev.actionId === 'save-draft') cfg.onConfirmSave?.();
              else if (ev.actionId === 'discard-draft') cfg.onDiscardDraft?.();
              else cfg.onAction?.(ev.actionId, ev.itemId);
            },
          },
          zeroLine: evaluated.headlineSub || 'No rows recorded for this custom view yet.',
        };
      },
    },
  };
}
