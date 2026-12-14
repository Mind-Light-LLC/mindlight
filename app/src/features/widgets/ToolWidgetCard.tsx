import { GlassCard } from '@components/ui/glass';
import { resolveProgramSurfaceModule } from '@features/program-surfaces';
import {
  bodyStyle,
  cardStyle,
  kindStyle,
  metaStyle,
  MUTED_INK,
  titleStyle,
} from './widgetCardStyles';
import { sourceLine } from './widgetCopy';
import type { ToolWidgetView } from './widgetTypes';

export interface ToolWidgetCardProps {
  tool: ToolWidgetView;
  accent: string;
  nonprofitId: string;
}

/**
 * A tool: a governed part drawn by the program-surfaces registry, the same renderer a
 * program's own surface uses (widget-model.md, "Tools"). Tools never run and never
 * spend the allowance, so the card says Free and carries no Run now.
 */
export function ToolWidgetCard({ tool, accent, nonprofitId }: ToolWidgetCardProps) {
  const Part = resolveProgramSurfaceModule(tool.part);
  const titleId = `widget-${tool.installId}-title`;

  return (
    <GlassCard accent={accent} style={cardStyle} aria-labelledby={titleId} data-widget-kind="tool">
      <div>
        <h3 id={titleId} style={titleStyle}>
          {tool.title}
        </h3>
        <p style={metaStyle}>
          <span style={kindStyle}>Tool · Free</span> · {sourceLine(tool.source)}
        </p>
      </div>
      {tool.programId ? (
        <Part
          module={{
            id: tool.installId,
            type: tool.part,
            title: tool.title,
            layout: 'full',
            config: tool.config,
            visibility: 'staff',
          }}
          programId={tool.programId}
          nonprofitId={nonprofitId}
        />
      ) : (
        <p style={{ ...bodyStyle, color: MUTED_INK }}>
          This tool is not attached to a program yet, so it has nothing to show.
        </p>
      )}
    </GlassCard>
  );
}
