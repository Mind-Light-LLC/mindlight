import { GlassCard } from '@components/ui/glass';
import {
  cardStyle,
  chipStyle,
  kindStyle,
  metaStyle,
  MUTED_INK,
  titleStyle,
} from './widgetCardStyles';
import { sourceLine } from './widgetCopy';
import type { KitWidgetView } from './widgetTypes';

export interface KitWidgetCardProps {
  kit: KitWidgetView;
  accent: string;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * A kit: a named bundle of tools and tasks (widget-model.md, "Kits"). The card names
 * its children as chips; each chip says its kind in words, not only by colour.
 */
export function KitWidgetCard({ kit, accent }: KitWidgetCardProps) {
  const tools = kit.children.filter((child) => child.kind === 'tool').length;
  const tasks = kit.children.length - tools;
  const titleId = `widget-${kit.installId}-title`;

  return (
    <GlassCard accent={accent} style={cardStyle} aria-labelledby={titleId} data-widget-kind="kit">
      <div>
        <h3 id={titleId} style={titleStyle}>
          {kit.title}
        </h3>
        <p style={metaStyle}>
          <span style={kindStyle}>Kit</span> · {sourceLine(kit.source)} · {count(tools, 'tool')},{' '}
          {count(tasks, 'task')}
        </p>
      </div>
      {kit.children.length > 0 ? (
        <ul
          aria-label={`In ${kit.title}`}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', margin: 0, padding: 0 }}
        >
          {kit.children.map((child) => (
            <li
              key={child.key}
              style={{
                ...chipStyle(child.kind === 'tool' ? accent : MUTED_INK),
                listStyle: 'none',
              }}
            >
              {child.title} · {child.kind}
            </li>
          ))}
        </ul>
      ) : (
        <p style={metaStyle}>This kit is empty.</p>
      )}
    </GlassCard>
  );
}
