/**
 * Dev-only gallery of the ten card stencils (`/__previews/card-stencils`): every stencil
 * at every size and in every state, each in the real card frame, from placeholder
 * fixtures. `?scene=evening|morning` picks the scene, `?stencil=<kind>` one stencil and
 * `?state=<state>` one state. A narrow page draws only the sizes its grid can hold, as
 * the card page does. Nothing here reads or writes a record.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  CHART_VARIANTS,
  CardFrame,
  GRID_GAP,
  GRID_ROW_HEIGHT,
  STENCIL_KINDS,
  StencilFace,
  cardSize,
  clampCardSize,
  defineCard,
  sizeClass,
} from '@features/widgets';
import type {
  CardDefinition,
  CardPage,
  CardSize,
  CardSlot,
  CardStencil,
  StencilKind,
  StencilModels,
} from '@features/widgets';
import {
  CHART_VARIANT_SAMPLES,
  GALLERY_SIZES,
  GALLERY_STATES,
  GALLERY_STATE_LABEL,
  STENCIL_SAMPLES,
  galleryFrameState,
  parseGalleryState,
  parseGalleryStencil,
} from './stencilGalleryFixtures';
import type { GalleryState } from './stencilGalleryFixtures';
import styles from './stencilGallery.module.css';

type Scene = 'evening' | 'morning';

/** A column about as wide as one on a workspace page beside the rail, in pixels. */
const COLUMN_PX = 264;
const MOST_COLUMNS = 5;

/** A card held still: placed, never arranged and never dragged. */
const STILL: CardSlot['controls'] = {
  arranging: false,
  busy: null,
  handle: null,
  onNextSize: null,
  onCornerDown: null,
};

const noop = () => undefined;

/** How many card-wide columns fit the gallery, measured from its own width. */
function useGalleryColumns(ref: RefObject<HTMLElement>): number {
  const [columns, setColumns] = useState(MOST_COLUMNS);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const measure = () => {
      const width = element.clientWidth;
      // Not laid out (a test's document): keep the widest gallery.
      if (width === 0) return;
      const fit = Math.floor((width + GRID_GAP) / (COLUMN_PX + GRID_GAP));
      setColumns(Math.min(MOST_COLUMNS, Math.max(1, fit)));
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [ref]);
  return columns;
}

function galleryCard(kind: StencilKind, title: string, page: CardPage): CardDefinition {
  return defineCard({
    key: `stencil-${kind}`,
    title,
    page,
    group: 'programs',
    hasSummaryFace: true,
    size: { min: cardSize(1, 1), max: cardSize(2, 2) },
  });
}

/** The sizes a grid this many columns wide draws, each once: a narrow grid has fewer. */
function shownSizes(card: CardDefinition, columns: number): CardSize[] {
  const sizes = GALLERY_SIZES.map(({ size }) => clampCardSize(size, card, columns));
  const same = (a: CardSize, b: CardSize) => a.colSpan === b.colSpan && a.rowSpan === b.rowSpan;
  return sizes.filter((size, idx) => sizes.findIndex((other) => same(other, size)) === idx);
}

/** A stencil and its model, declared the way a card module declares them. */
function sampleStencil<K extends StencilKind>(kind: K, model: StencilModels[K]): CardStencil {
  return { kind, useModel: () => model } as CardStencil;
}

interface GalleryRowProps {
  readonly label: string;
  readonly card: CardDefinition;
  readonly icon: LucideIcon;
  readonly sizes: readonly CardSize[];
  readonly columns: number;
  readonly state: GalleryState;
  readonly stencil: CardStencil;
}

/** One state of a stencil (or one chart variant) at every size the grid holds. */
function GalleryRow({ label, card, icon, sizes, columns, state, stencil }: GalleryRowProps) {
  return (
    <div className={styles.row} data-state={state}>
      <p className={styles.rowLabel}>{label}</p>
      <div className={styles.grid} data-cols={columns}>
        {sizes.map((size) => {
          const slot: CardSlot = {
            card,
            visibility: state === 'summary' ? 'summary' : 'full',
            savedSize: size,
            size,
            sizeClass: sizeClass(size),
            lifted: false,
            controls: STILL,
          };
          return (
            <div
              key={`${size.colSpan}x${size.rowSpan}`}
              className={styles.cell}
              data-w={size.colSpan}
              data-h={size.rowSpan}
            >
              <CardFrame slot={slot} icon={icon} state={galleryFrameState(state)} onOpen={noop}>
                <StencilFace
                  stencil={stencil}
                  slot={slot}
                  icon={icon}
                  open={noop}
                  stale={state === 'stale'}
                />
              </CardFrame>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface StencilSectionProps {
  readonly kind: StencilKind;
  readonly states: readonly GalleryState[];
  readonly columns: number;
  /** Draw each chart variant too, ready. */
  readonly variants: boolean;
}

function StencilSection({ kind, states, columns, variants }: StencilSectionProps) {
  const sample = STENCIL_SAMPLES[kind];
  const card = useMemo(() => galleryCard(kind, sample.title, sample.page), [kind, sample]);
  const row = { card, icon: sample.icon, sizes: shownSizes(card, columns), columns };
  const ready = sampleStencil(kind, sample.ready);
  const zero = sampleStencil(kind, sample.zero);
  const headingId = `stencil-gallery-${kind}`;
  return (
    <section className={styles.section} aria-labelledby={headingId} data-stencil={kind}>
      <header className={styles.sectionHead}>
        <h2 id={headingId} className={styles.name}>
          {kind.charAt(0).toUpperCase() + kind.slice(1)}
        </h2>
        <p className={styles.purpose}>{sample.purpose}</p>
      </header>
      {states.map((state) => (
        <GalleryRow
          key={state}
          {...row}
          label={GALLERY_STATE_LABEL[state]}
          state={state}
          stencil={state === 'zero' ? zero : ready}
        />
      ))}
      {variants
        ? CHART_VARIANTS.map((variant) => (
            <GalleryRow
              key={variant}
              {...row}
              label={`Chart variant: ${variant}`}
              state="ready"
              stencil={sampleStencil('chart', CHART_VARIANT_SAMPLES[variant])}
            />
          ))
        : null}
    </section>
  );
}

export default function StencilGalleryPage() {
  const params = new URLSearchParams(window.location.search);
  const scene: Scene = params.get('scene') === 'morning' ? 'morning' : 'evening';
  const onlyKind = parseGalleryStencil(params.get('stencil'));
  const onlyState = parseGalleryState(params.get('state'));
  const kinds = onlyKind ? [onlyKind] : STENCIL_KINDS;
  const states = onlyState ? [onlyState] : GALLERY_STATES;
  const sectionsRef = useRef<HTMLDivElement>(null);
  const columns = useGalleryColumns(sectionsRef);
  // The grid's own row height and gap, so the gallery draws cards at the page's sizes.
  const metrics = { '--gallery-row': `${GRID_ROW_HEIGHT}px`, '--gallery-gap': `${GRID_GAP}px` };

  // The theme contract's :root arm themes portals too, as DashboardFrame does.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', scene);
    return () => {
      if (previous === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', previous);
    };
  }, [scene]);

  return (
    <div data-ml-scene={scene}>
      <main
        className={styles.page}
        data-scene-native="true"
        data-testid="stencil-gallery"
        style={metrics as CSSProperties}
      >
        <h1 className={styles.title}>Card stencils</h1>
        {/* UI-STATE-03: every card below is a fixture, and the page says so. */}
        <p className={styles.note} data-sample="true">
          Sample cards: every stencil at every size and in every state, built from placeholder
          fixtures, not an organization&apos;s data. Nothing here is saved.
        </p>
        <div ref={sectionsRef} className={styles.sections}>
          {kinds.map((kind) => (
            <StencilSection
              key={kind}
              kind={kind}
              states={states}
              columns={columns}
              variants={kind === 'chart' && !onlyState}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
