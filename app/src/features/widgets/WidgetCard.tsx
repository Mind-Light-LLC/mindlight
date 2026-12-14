import { KitWidgetCard } from './KitWidgetCard';
import { TaskWidgetCard } from './TaskWidgetCard';
import { ToolWidgetCard } from './ToolWidgetCard';
import type { WidgetView } from './widgetTypes';

export interface WidgetCardProps {
  widget: WidgetView;
  accent: string;
  nonprofitId: string;
  onRunNow?: (installId: string) => void;
  runPending?: boolean;
  now?: Date;
}

/** One widget card, by kind: tool, task or kit (widget-model.md). */
export function WidgetCard({
  widget,
  accent,
  nonprofitId,
  onRunNow,
  runPending,
  now,
}: WidgetCardProps) {
  switch (widget.kind) {
    case 'task':
      return (
        <TaskWidgetCard
          task={widget}
          accent={accent}
          onRunNow={onRunNow}
          runPending={runPending}
          now={now}
        />
      );
    case 'tool':
      return <ToolWidgetCard tool={widget} accent={accent} nonprofitId={nonprofitId} />;
    case 'kit':
      return <KitWidgetCard kit={widget} accent={accent} />;
  }
}
