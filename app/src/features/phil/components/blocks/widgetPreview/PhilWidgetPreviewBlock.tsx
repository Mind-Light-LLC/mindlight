import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import {
  CardFrame,
  V8ViewCard,
  createCustomViewCardModule,
  philCantShowState,
  sizeClass,
  tabDoor,
  type CardPage,
  type CardSlot,
  type CardState,
  type V8ViewCardProps,
} from '@features/widgets';
import {
  faceLabel,
  workspaceLabel,
  type PhilWidgetPreviewClientBlock,
  type WidgetAddState,
  type WidgetPreviewView,
} from './widgetPreviewModel';
import { useWidgetAdd, useWidgetNumbers, type WidgetNumbersState } from './useWidgetPreview';
import styles from './philWidgetPreview.module.css';

/**
 * Thread 7, "add a card to my workspace": the card Phil staged, drawn in the
 * chat the way it will look on the page. The face is the installed view card's
 * own (`V8ViewCard` in `CardFrame`) over today's numbers; when they can't load,
 * the frame shows its standard "Phil can't show this yet" state and no figure.
 *
 * It lands only on the workspace the person asked about (the draft's `tab`;
 * open decision #11 default), and Add runs the existing staged-widget approval
 * (T17), whose rules are unchanged. The preview itself writes nothing.
 * Dark behind `phil.widget_create`: the answer slot builds this block only
 * when the flag is on.
 */
export interface PhilWidgetPreviewBlockProps {
  block: PhilWidgetPreviewClientBlock;
  /** False in a read-only shared thread: Add is shown but cannot run. */
  allowApply?: boolean;
  'data-testid'?: string;
}

const CARD_PAGE_FOR_TAB: Readonly<Record<string, CardPage>> = {
  home: 'home',
  financials: 'finances',
  grants: 'grants',
  donors: 'donors',
  programs: 'programs',
  events: 'events',
  campaigns: 'campaigns',
  team: 'team',
  verification: 'verification',
};

const STATIC_CONTROLS: CardSlot['controls'] = {
  arranging: false,
  busy: null,
  handle: null,
  onNextSize: null,
  onCornerDown: null,
};

type RenderDescriptor = V8ViewCardProps['descriptor'];

const NO_VIEW_NOTE = "Phil can't show this yet. This card has no live numbers to preview.";

function frameState(numbers: WidgetNumbersState, tab: string): CardState {
  if (numbers.status === 'loading') return { status: 'loading' };
  if (numbers.status === 'ready') return { status: 'ready' };
  return philCantShowState({
    message: "Today's numbers could not load. The card shows them once it is on your page.",
    primary: tabDoor(tab, `Open ${workspaceLabel(tab)}`),
  });
}

function PreviewFace({
  view,
  tab,
  numbers,
}: {
  view: WidgetPreviewView | null;
  tab: string;
  numbers: WidgetNumbersState;
}) {
  const page = CARD_PAGE_FOR_TAB[tab] ?? 'home';
  const descriptor: RenderDescriptor | null = view;
  // The installed card's own definition (size, group, icon); its pop-up is never drawn here.
  const module = useMemo(
    () =>
      descriptor
        ? createCustomViewCardModule({
            key: 'phil-widget-preview',
            page,
            descriptor,
            viewerScope: 'staff_and_up',
            sharedPublicly: false,
            canLead: false,
            orgVerified: false,
          })
        : null,
    [descriptor, page],
  );
  if (!module || !descriptor) {
    return <p className={styles.noFace}>{NO_VIEW_NOTE}</p>;
  }
  const size = module.card.defaultSize;
  const slot: CardSlot = {
    card: module.card,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass: sizeClass(size),
    lifted: false,
    controls: STATIC_CONTROLS,
  };
  return (
    <div
      className={styles.face}
      data-span={descriptor.span ?? 'standard'}
      data-rows={Math.min(3, Math.max(1, size.rowSpan))}
    >
      <CardFrame slot={slot} icon={module.icon} state={frameState(numbers, tab)}>
        {numbers.status === 'ready' ? (
          <V8ViewCard descriptor={descriptor} visibility="full" snapshot={numbers.snapshot} />
        ) : null}
      </CardFrame>
    </div>
  );
}

function addNote(state: WidgetAddState, allowApply: boolean): string | null {
  if (!allowApply) return 'This thread is read only, so the card cannot be added from here.';
  if (state.phase === 'finding') return 'Finding this draft in your approvals.';
  if (state.phase === 'ready' || state.phase === 'adding') return null;
  return state.note;
}

export function PhilWidgetPreviewBlock({
  block,
  allowApply = true,
  'data-testid': testId = 'phil-widget-preview',
}: PhilWidgetPreviewBlockProps) {
  const { draft, nonprofitId, conversationId } = block;
  const numbers = useWidgetNumbers(nonprofitId, draft);
  const { state, add } = useWidgetAdd(nonprofitId, conversationId, draft);
  const place = workspaceLabel(draft.tab);
  const face = faceLabel(draft.face);
  const canAdd = allowApply && (state.phase === 'ready' || state.phase === 'refused');
  const note = addNote(state, allowApply);
  const added = state.phase === 'added';

  return (
    <section
      className={styles.preview}
      aria-label={`Card preview: ${draft.name}`}
      data-testid={testId}
      data-state={added ? 'added' : 'staged'}
    >
      <div className={styles.top}>
        <p className={styles.eyebrow}>Card preview</p>
        {added ? null : (
          <span className={styles.lock}>
            <Lock size={12} aria-hidden />
            Not on your page until you add it
          </span>
        )}
      </div>
      {/* With a view the card frame carries the title, as it will on the page. */}
      {draft.view ? null : <h3 className={styles.title}>{draft.name}</h3>}
      {draft.summary ? <p className={styles.detail}>{draft.summary}</p> : null}
      <PreviewFace view={draft.view} tab={draft.tab} numbers={numbers} />
      <dl className={styles.chips}>
        <div className={styles.chip}>
          <dt>Lands on</dt>
          <dd data-testid={`${testId}-place`}>{place}</dd>
        </div>
        {face ? (
          <div className={styles.chip}>
            <dt>Face</dt>
            <dd>{face}</dd>
          </div>
        ) : null}
        {draft.view ? (
          <div className={styles.chip}>
            <dt>Size</dt>
            <dd>{draft.view.span === 'wide' ? 'Wide' : 'Standard'}</dd>
          </div>
        ) : null}
      </dl>
      <div className={styles.controls}>
        {added ? null : (
          <GlassButton
            type="button"
            size="md"
            tone="gold"
            disabled={!canAdd}
            onClick={() => void add()}
            data-approval="required"
            data-testid={`${testId}-add`}
          >
            {state.phase === 'adding' ? `Adding to ${place}` : `Add to ${place}`}
          </GlassButton>
        )}
        {note ? (
          <p className={styles.note} role="status" data-testid={`${testId}-note`}>
            {note}
          </p>
        ) : null}
      </div>
    </section>
  );
}
