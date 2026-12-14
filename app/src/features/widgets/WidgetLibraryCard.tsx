import type { WidgetLibraryTemplate } from '@api';
import { ink, line, radius, surface, typography } from '@styles/tokens';

export type LibraryItem = Omit<WidgetLibraryTemplate, 'reviewStatus'> & { reviewStatus: string };

interface WidgetLibraryCardProps {
  item: LibraryItem;
  installed: boolean;
  adding: boolean;
  busy: boolean;
  onAdd: (templateId: string) => void;
}

const kindLine: Record<LibraryItem['kind'], string> = {
  tool: 'Tool · free',
  task: 'Task · uses allowance when delivered',
  kit: 'Kit · task steps use allowance when delivered',
  view: 'View · live chart card',
};

function addLabel(item: LibraryItem, installed: boolean, adding: boolean): string {
  if (installed) return `Already on page: ${item.name}`;
  if (!item.installable) {
    return item.reviewStatus === 'rejected' || item.reviewStatus === 'retired'
      ? `Unavailable: ${item.name}`
      : `Setup incomplete: ${item.name}`;
  }
  return adding ? `Adding ${item.name}` : `Add ${item.name}`;
}

export function WidgetLibraryCard({
  item,
  installed,
  adding,
  busy,
  onAdd,
}: WidgetLibraryCardProps) {
  const disabled = installed || !item.installable || busy;
  return (
    <article
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        minHeight: 215,
        padding: '1rem',
        border: `1px solid ${line.base}`,
        borderRadius: radius.lg,
        background: surface.raised,
      }}
    >
      <div>
        <p
          style={{
            margin: '0 0 0.4rem',
            color: ink[600],
            fontSize: typography.xs,
            fontWeight: typography.bold,
          }}
        >
          {kindLine[item.kind]}
        </p>
        <h4
          style={{
            margin: 0,
            color: ink[900],
            fontFamily: typography.serif,
            fontSize: typography.lg,
          }}
        >
          {item.name}
        </h4>
      </div>
      <p style={{ margin: 0, color: ink[700], fontSize: typography.sm, lineHeight: 1.5 }}>
        {item.summary}
      </p>
      <button
        type="button"
        aria-label={addLabel(item, installed, adding)}
        disabled={disabled}
        onClick={() => onAdd(item.id)}
        style={{
          marginTop: 'auto',
          alignSelf: 'flex-start',
          minHeight: 42,
          padding: '0.45rem 0.85rem',
          border: `1px solid ${line.base}`,
          borderRadius: radius.pill,
          background: surface.raised,
          color: ink[700],
          fontSize: typography.sm,
          fontWeight: typography.semibold,
          opacity: disabled ? 0.55 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        {installed
          ? 'On this page'
          : adding
            ? 'Adding…'
            : item.installable
              ? 'Add to page'
              : 'Unavailable'}
      </button>
    </article>
  );
}
