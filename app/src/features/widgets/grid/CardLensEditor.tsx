/**
 * Expanded mutable card lens editor rendered inside `CardLensBar` when "Tune card" is open:
 * lets a user or org lead customize title, summary note, focus filter, time window, and mark,
 * or fork a new card onto the grid, ask Phil to reshape, or reset to baseline.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { GitFork, RotateCcw, Sparkles } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import type {
  CardLensOverride,
  CardMarkChoice,
  CardPhilAuthority,
  CardTimeWindow,
} from './cardLensStore';
import type { CardModule } from './cardModule';
import { dispatchPhilCardCommand } from './usePhilCardCommands';
import v8Chrome from './v8Chrome.module.css';

export const WINDOW_OPTIONS: readonly { value: CardTimeWindow; label: string }[] = [
  { value: 'all_active', label: 'All active' },
  { value: 'next_30_days', label: '30 days' },
  { value: 'next_90_days', label: '90 days' },
  { value: 'fiscal_year', label: 'Fiscal year' },
];

export const MARK_OPTIONS: readonly { value: CardMarkChoice; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'table', label: 'Table' },
  { value: 'bars', label: 'Bars' },
  { value: 'rings', label: 'Donut' },
  { value: 'meters', label: 'Meters' },
];

const LABEL_STYLE: CSSProperties = {
  fontSize: typography.xs,
  fontWeight: typography.bold,
  color: 'var(--wg-muted, var(--ml-color-text-muted))',
};
const INPUT_STYLE: CSSProperties = {
  padding: '0.42rem 0.65rem',
  borderRadius: radius.md,
  border: '1px solid var(--wg-line-2, var(--ml-color-border-strong))',
  background: 'var(--wg-card, var(--ml-color-surface-card))',
  color: 'var(--wg-ink, var(--ml-color-text-primary))',
  fontSize: typography.sm,
};
const EDITOR_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.65rem',
  paddingTop: '0.55rem',
  borderTop: '1px solid var(--wg-line, var(--ml-color-border-subtle))',
};

export function buildForkPrompt(args: {
  readonly baseTitle: string;
  readonly draftTitle: string;
  readonly filterQuery: string;
  readonly window: CardTimeWindow;
  readonly mark: CardMarkChoice;
}): string {
  const parts = [`Create a card based on "${args.baseTitle}"`];
  const nextTitle = args.draftTitle.trim();
  if (nextTitle && nextTitle !== args.baseTitle) parts.push(`titled "${nextTitle}"`);
  if (args.filterQuery.trim()) parts.push(`focused on ${args.filterQuery.trim()}`);
  if (args.window !== 'all_active') {
    const w = WINDOW_OPTIONS.find((opt) => opt.value === args.window)?.label ?? args.window;
    parts.push(`for ${w.toLowerCase()}`);
  }
  if (args.mark !== 'default') {
    const m = MARK_OPTIONS.find((opt) => opt.value === args.mark)?.label ?? args.mark;
    parts.push(`as ${m.toLowerCase()}`);
  }
  return `${parts.join(' ')}.`;
}

function PillFieldset<T extends string>(p: {
  readonly legend: string;
  readonly options: readonly { value: T; label: string }[];
  readonly selected: T;
  readonly onSelect: (next: T) => void;
}) {
  return (
    <fieldset className={v8Chrome.v8StyleFieldset}>
      <legend>{p.legend}</legend>
      <div className={v8Chrome.v8StylePills}>
        {p.options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={v8Chrome.v8StylePill}
            aria-pressed={p.selected === opt.value}
            onClick={() => p.onSelect(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function TextInputField(p: {
  readonly label: string;
  readonly value: string;
  readonly placeholder: string;
  readonly onChange: (next: string) => void;
}) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      <label htmlFor={id} style={LABEL_STYLE}>
        {p.label}
      </label>
      <input
        id={id}
        type="text"
        value={p.value}
        placeholder={p.placeholder}
        onChange={(e) => p.onChange(e.target.value)}
        style={INPUT_STYLE}
      />
    </div>
  );
}

export interface CardLensEditorProps {
  readonly module: CardModule;
  readonly override: CardLensOverride | null;
  readonly philAuthority: CardPhilAuthority;
  readonly canSaveForOrg: boolean;
  readonly onSavePersonal: (patch: Omit<Partial<CardLensOverride>, 'updatedAt'>) => void;
  readonly onSaveOrg: (patch: Omit<Partial<CardLensOverride>, 'updatedAt'>) => void;
  readonly onReset: () => void;
  readonly onAskPhil?: (module: CardModule) => void;
}

export function CardLensEditor(props: CardLensEditorProps) {
  const { module, override, philAuthority, canSaveForOrg } = props;
  const { card, popup } = module;
  const [draftTitle, setDraftTitle] = useState(override?.title ?? '');
  const [draftSentence, setDraftSentence] = useState(override?.sentence ?? '');
  const [draftFilter, setDraftFilter] = useState(override?.filterQuery ?? '');
  const [draftWindow, setDraftWindow] = useState<CardTimeWindow>(override?.window ?? 'all_active');
  const [draftMark, setDraftMark] = useState<CardMarkChoice>(override?.markOverride ?? 'default');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    setDraftTitle(override?.title ?? '');
    setDraftSentence(override?.sentence ?? '');
    setDraftFilter(override?.filterQuery ?? '');
    setDraftWindow(override?.window ?? 'all_active');
    setDraftMark(override?.markOverride ?? 'default');
  }, [
    card.key,
    override?.title,
    override?.sentence,
    override?.filterQuery,
    override?.window,
    override?.markOverride,
  ]);

  const buildPatch = () => ({
    title: draftTitle.trim() || undefined,
    sentence: draftSentence.trim() || undefined,
    filterQuery: draftFilter.trim() || undefined,
    window: draftWindow,
    markOverride: draftMark,
    philAuthority,
  });

  const makePrompt = (fallbackTitle: string) =>
    buildForkPrompt({
      baseTitle: card.title,
      draftTitle: draftTitle.trim() || fallbackTitle,
      filterQuery: draftFilter,
      window: draftWindow,
      mark: draftMark,
    });

  const smBtn = `${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`;
  return (
    <div data-testid="card-lens-editor" style={EDITOR_STYLE}>
      <div
        style={{
          display: 'grid',
          gap: '0.55rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        }}
      >
        <TextInputField
          label="Card title"
          value={draftTitle}
          placeholder={card.title}
          onChange={setDraftTitle}
        />
        <TextInputField
          label="Focus filter"
          value={draftFilter}
          placeholder="Fund, donor, program, or keyword"
          onChange={setDraftFilter}
        />
      </div>
      <TextInputField
        label="Summary note"
        value={draftSentence}
        placeholder={popup.sentence ?? 'One-line note shown under the card heading'}
        onChange={setDraftSentence}
      />
      <PillFieldset<CardTimeWindow>
        legend="Time window"
        options={WINDOW_OPTIONS}
        selected={draftWindow}
        onSelect={setDraftWindow}
      />
      <PillFieldset<CardMarkChoice>
        legend="View mark"
        options={MARK_OPTIONS}
        selected={draftMark}
        onSelect={setDraftMark}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
        <button
          type="button"
          className={`${smBtn} ${v8Chrome.v8BtnPri}`}
          onClick={() => {
            props.onSavePersonal(buildPatch());
            setStatusNote('Saved for your view.');
          }}
        >
          Save for me
        </button>
        <button
          type="button"
          className={smBtn}
          disabled={!canSaveForOrg}
          onClick={() => {
            if (!canSaveForOrg) return;
            props.onSaveOrg(buildPatch());
            setStatusNote('Saved for everyone in this organization.');
          }}
        >
          Save for org
        </button>
        <button
          type="button"
          className={smBtn}
          onClick={() => {
            const title = draftTitle.trim() || `${card.title} focus`;
            dispatchPhilCardCommand({
              action: 'fork',
              page: card.page,
              cardKey: card.key,
              title,
              prompt: makePrompt(title),
            });
            setStatusNote('Phil is drafting the forked card on this page.');
          }}
        >
          <GitFork size={13} aria-hidden="true" />
          <span>Fork as new card</span>
        </button>
        <button
          type="button"
          className={smBtn}
          onClick={() => {
            props.onAskPhil?.(module);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('open-phil', {
                  detail: {
                    prompt: `Reshape ${card.title}: ${makePrompt(card.title)}`,
                    cardKey: card.key,
                    page: card.page,
                  },
                }),
              );
            }
            setStatusNote('Sent card context to Phil.');
          }}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>Ask Phil to reshape</span>
        </button>
        <button
          type="button"
          className={smBtn}
          onClick={() => {
            props.onReset();
            setStatusNote('Restored Mind Light baseline.');
          }}
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>Reset to default</span>
        </button>
      </div>
      {statusNote ? (
        <p role="status" style={{ ...LABEL_STYLE, margin: 0, fontWeight: typography.normal }}>
          {statusNote}
        </p>
      ) : null}
    </div>
  );
}
