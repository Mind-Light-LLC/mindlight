import React from 'react';
import { BookOpen, ClipboardCheck, Sparkles, type LucideIcon } from 'lucide-react';
import type { PhilLiveToolClass } from '../../hooks/philLiveToolSteps';
import { philLiveToolStepIcon } from '../../hooks/philLiveToolStepIcons';

/**
 * Presentational metadata for the read / action / skill tool classes: the human
 * label and the Lucide icon. Shared by the step row and its expanded detail so
 * the class is conveyed by icon PLUS text (never colour alone, WCAG).
 *
 * Phil 3.5 keeps classes neutral: the icon takes the colour of the plate or line
 * it sits in (`currentColor`), because the only gold on a working turn is the
 * spinner. No `any`.
 */

interface ToolClassMeta {
  label: string;
  Icon: LucideIcon;
}

const TOOL_CLASS_META: Record<PhilLiveToolClass, ToolClassMeta> = {
  read: { label: 'Read', Icon: BookOpen },
  action: { label: 'Action', Icon: ClipboardCheck },
  skill: { label: 'Skill', Icon: Sparkles },
};

/** Metadata (label / icon) for a tool class. Defaults to `read`. */
export function toolClassMeta(toolClass: PhilLiveToolClass): ToolClassMeta {
  return TOOL_CLASS_META[toolClass] ?? TOOL_CLASS_META.read;
}

/** The step's icon (per tool when named, else per class). `aria-hidden`: the words carry meaning. */
export function ToolClassIcon({
  toolClass,
  toolName,
  size = 12,
}: {
  toolClass: PhilLiveToolClass;
  toolName?: string;
  size?: number;
}) {
  const meta = toolClassMeta(toolClass);
  const Icon = toolName ? philLiveToolStepIcon(toolName, toolClass) : meta.Icon;
  return <Icon size={size} strokeWidth={2} aria-hidden style={{ flexShrink: 0 }} />;
}
