import { WIDGET_TRIGGER_EVENTS, type WidgetTriggerEvent } from '@lib/widgetDescriptorV1';
import { PROGRAM_SURFACE_MODULE_LABELS, PROGRAM_SURFACE_MODULE_TYPES } from '@lib/programSurfaceV1';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import type * as BT from './builderTypes';
import styles from './widgetBuilder.module.css';

export interface StarterKitReviewItem {
  readonly kind: 'tool' | 'task';
  readonly title: string;
  readonly tab: string;
  readonly summary: string;
  readonly level?: 'suggest' | 'approve';
  readonly workflowKey?: string;
}

export interface StarterKitDescriptor {
  readonly kind: 'kit';
  readonly title: string;
  readonly tab?: string;
  readonly summary?: string;
  readonly items: ReadonlyArray<StarterKitReviewItem>;
}

export type ReviewDescriptor = BT.BuilderDescriptor | StarterKitDescriptor;

export interface LiveProposalEnvelope {
  readonly descriptor: ReviewDescriptor;
  readonly provenance?: BT.BuilderProvenance;
}

export interface ProposalReviewProps<D extends ReviewDescriptor = ReviewDescriptor> {
  descriptor: D;
  original?: D;
  disabled?: boolean;
  onChange?: (next: D) => void;
}

type CanonicalTab = 'Grants' | 'Donors' | 'Finances' | 'Programs';

export const CURATED_PROVENANCE: BT.BuilderProvenance = {
  provider: 'anthropic',
  modelId: 'curated-starter',
  proposedAt: '2026-11-01T00:00:00.000Z',
  promptSha256: '0'.repeat(64),
};

const FULL = { width: '100%' } as const;
const TAB_BENEFIT: Record<CanonicalTab, string> = {
  Grants: 'Grants workflow: tracks NOFO deadlines, report obligations, and submissions.',
  Donors: 'Donors workflow: keeps gift stewardship and lapsed-giver outreach moving.',
  Finances: 'Finances workflow: monitors restricted funds, cash runway, and budgets.',
  Programs: 'Programs workflow: organizes service records, inventory, and outcomes.',
};

const normalizeTab = (raw: string): CanonicalTab => {
  const k = raw.trim().toLowerCase();
  if (k === 'grants') return 'Grants';
  if (k === 'donors') return 'Donors';
  return k === 'financials' || k === 'finances' ? 'Finances' : 'Programs';
};
const label = (v: string): string => v.replace(/[._-]/g, ' ');
const toggle = <T extends string>(vals: T[], v: T, on: boolean): T[] =>
  on ? [...new Set([...vals, v])] : vals.filter((e) => e !== v);

export function isValidReviewDescriptor(desc: ReviewDescriptor, okDest = true): boolean {
  const title = desc.title.trim();
  if (!okDest || title.length < 3 || title.length > 80) return false;
  if (desc.kind === 'kit') {
    return (
      desc.items.length > 0 && desc.items.every((i) => Boolean(i.title.trim() && i.summary.trim()))
    );
  }
  return desc.kind === 'tool'
    ? Object.keys(desc.config).length === 0
    : Boolean(desc.summary.trim() && desc.actions.length > 0);
}

function GovernanceMeta({ kind, level }: { kind: 'tool' | 'task'; level?: 'suggest' | 'approve' }) {
  const tool = kind === 'tool';
  const copy = tool
    ? 'Record tool, never uses Phil allowance'
    : 'Uses allowance only when delivered';
  return (
    <div className={styles.kindRow}>
      <span className={styles.eyebrow}>
        {tool ? 'Free' : level === 'approve' ? 'Approve' : 'Suggest'}
      </span>
      <span className={styles.helper}>{copy}</span>
    </div>
  );
}

export function ProposalReview<D extends ReviewDescriptor = ReviewDescriptor>({
  descriptor,
  original,
  disabled = false,
  onChange,
}: ProposalReviewProps<D>) {
  const base = original ?? descriptor;
  const update = (patch: Record<string, unknown>) => onChange?.({ ...descriptor, ...patch } as D);
  const nameField = (
    <>
      <label className={styles.fieldLabel} htmlFor="widget-builder-name">
        Widget name
      </label>
      <input
        id="widget-builder-name"
        className={styles.input}
        value={descriptor.title}
        maxLength={80}
        onChange={(e) => update({ title: e.target.value })}
      />
    </>
  );

  if (descriptor.kind === 'kit') {
    const tabs = [...new Set(descriptor.items.map((i) => normalizeTab(i.tab)))];
    return (
      <fieldset className={styles.reviewFields} disabled={disabled}>
        <legend className={styles.reviewLegend}>Review starter kit</legend>
        {nameField}
        {descriptor.summary && <p className={styles.copy}>{descriptor.summary}</p>}
        {descriptor.items.length === 0 ? (
          <p className={styles.helper}>
            Starter kit has zero items queued. Choose at least one tool or task to confirm.
          </p>
        ) : (
          <>
            <div className={styles.choiceGroup}>
              <span className={styles.fieldLabel}>Workflow benefits by tab</span>
              {tabs.map((t) => (
                <p key={t} className={styles.helper}>
                  <strong>{t}:</strong> {TAB_BENEFIT[t]}
                </p>
              ))}
            </div>
            <div className={styles.choiceGroup}>
              <span className={styles.fieldLabel}>
                Included widgets ({descriptor.items.length})
              </span>
              {descriptor.items.map((item, idx) => (
                <div key={`${item.tab}-${item.title}-${idx}`} className={styles.choiceGroup}>
                  <div className={styles.kindRow}>
                    <strong className={styles.fieldLabel}>{item.title}</strong>
                    <span className={styles.eyebrow}>{normalizeTab(item.tab)}</span>
                  </div>
                  <GovernanceMeta kind={item.kind} level={item.level} />
                  <p className={styles.copy}>{item.summary}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </fieldset>
    );
  }

  const triggerOpts = [
    ...WIDGET_TRIGGER_EVENTS.map((ev: WidgetTriggerEvent) => ({ value: ev, label: label(ev) })),
    { value: '__schedule__', label: 'On a schedule' },
  ];
  const partOpts = PROGRAM_SURFACE_MODULE_TYPES.map((p) => ({
    value: p,
    label: PROGRAM_SURFACE_MODULE_LABELS[p],
  }));
  const onTrigger = (val: string) => {
    const sel = WIDGET_TRIGGER_EVENTS.find((i) => i === val);
    update({ trigger: sel ? { event: sel } : { schedule: '0 9 * * 1' } });
  };
  const onPart = (val: string) => {
    const part = PROGRAM_SURFACE_MODULE_TYPES.find((i) => i === val);
    if (part) update({ part });
  };
  const renderTaskChoices = (isReads: boolean) => {
    if (descriptor.kind !== 'task') return null;
    const all = base.kind === 'task' ? (isReads ? base.reads : base.actions) : [];
    const sel = isReads ? descriptor.reads : descriptor.actions;
    const legend = isReads ? 'Records it may read' : 'Actions Phil may suggest';
    const empty = isReads ? 'No record fields selected.' : 'No governed actions selected.';
    return (
      <fieldset className={styles.choiceGroup}>
        <legend className={styles.fieldLabel}>{legend}</legend>
        {all.length ? (
          all.map((i) => (
            <label key={i} className={styles.choice}>
              <Checkbox
                checked={sel.includes(i)}
                disabled={disabled}
                onChange={(e) =>
                  update(
                    isReads
                      ? { reads: toggle(sel, i, e.target.checked) }
                      : { actions: toggle(sel, i, e.target.checked) },
                  )
                }
              />
              <span>{label(i)}</span>
            </label>
          ))
        ) : (
          <p className={styles.helper}>{empty}</p>
        )}
      </fieldset>
    );
  };
  const curTrigger =
    descriptor.kind === 'task' && 'event' in descriptor.trigger
      ? descriptor.trigger.event
      : '__schedule__';

  return (
    <fieldset className={styles.reviewFields} disabled={disabled}>
      <legend className={styles.reviewLegend}>Review and edit</legend>
      <GovernanceMeta
        kind={descriptor.kind}
        level={descriptor.kind === 'task' ? descriptor.defaultLevel : undefined}
      />
      <p className={styles.helper}>{TAB_BENEFIT[normalizeTab(descriptor.tab)]}</p>
      {nameField}
      {descriptor.kind === 'task' ? (
        <>
          <label className={styles.fieldLabel} htmlFor="widget-builder-summary">
            What Phil will prepare
          </label>
          <textarea
            id="widget-builder-summary"
            className={styles.textarea}
            rows={3}
            maxLength={240}
            value={descriptor.summary}
            onChange={(e) => update({ summary: e.target.value })}
          />
          <label className={styles.fieldLabel} htmlFor="widget-builder-trigger">
            When it runs
          </label>
          <CustomSelect
            id="widget-builder-trigger"
            aria-label="When it runs"
            style={FULL}
            value={curTrigger}
            onChange={(e) => onTrigger(e.target.value)}
            options={triggerOpts}
          />
          {'schedule' in descriptor.trigger && (
            <>
              <label className={styles.fieldLabel} htmlFor="widget-builder-schedule">
                Schedule
              </label>
              <input
                id="widget-builder-schedule"
                className={styles.input}
                value={descriptor.trigger.schedule}
                onChange={(e) => update({ trigger: { schedule: e.target.value } })}
              />
            </>
          )}
          {renderTaskChoices(true)}
          {renderTaskChoices(false)}
          <fieldset className={styles.choiceGroup}>
            <legend className={styles.fieldLabel}>Blocked actions</legend>
            {descriptor.forbids.length ? (
              descriptor.forbids.map((f) => (
                <span key={f} className={styles.choice}>
                  {label(f)}
                </span>
              ))
            ) : (
              <p className={styles.helper}>No blocked actions listed in this proposal.</p>
            )}
          </fieldset>
          <p className={styles.helper}>
            {descriptor.defaultLevel === 'approve'
              ? 'Starts at Approve. A teammate approves before delivery.'
              : 'Starts at Suggest. A person decides what Phil prepares.'}
          </p>
        </>
      ) : (
        <>
          <label className={styles.fieldLabel} htmlFor="widget-builder-part">
            Program tool
          </label>
          <CustomSelect
            id="widget-builder-part"
            aria-label="Program tool"
            style={FULL}
            value={descriptor.part}
            onChange={(e) => onPart(e.target.value)}
            options={partOpts}
          />
          <p className={styles.helper}>
            This tool shows existing program records and uses no task allowance.
          </p>
        </>
      )}
    </fieldset>
  );
}
