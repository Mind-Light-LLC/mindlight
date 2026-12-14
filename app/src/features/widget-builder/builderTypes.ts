import type { TaskDescriptorV1, ToolDescriptorV1 } from '@lib/widgetDescriptorV1';

export type BuilderTab = 'grants' | 'donors' | 'programs' | 'financials';
export type BuilderKind = 'task' | 'tool';
export type BuilderDescriptor = TaskDescriptorV1 | ToolDescriptorV1;

export interface BuilderProvenance {
  provider: 'anthropic' | 'openai';
  modelId: string;
  proposedAt: string;
  promptSha256: string;
}

export interface BuilderProposal {
  descriptor: BuilderDescriptor;
  provenance: BuilderProvenance;
}

export type ProposalOutcome =
  { ok: true; proposal: BuilderProposal } | { ok: false; error: string };

export type SaveOutcome = { ok: true } | { ok: false; error: string };

export interface SaveWidgetInput {
  descriptor: BuilderDescriptor;
  provenance: BuilderProvenance;
  pageId: string | null;
  programId: string | null;
}

export interface BuilderDestination {
  id: string;
  title: string;
}

export interface WidgetBuilderDrawerProps {
  open: boolean;
  tab: BuilderTab;
  pages: readonly BuilderDestination[];
  programs?: readonly BuilderDestination[];
  initialPageId?: string | null;
  onPropose: (input: {
    tab: BuilderTab;
    kind: BuilderKind;
    prompt: string;
  }) => Promise<ProposalOutcome>;
  onSave: (input: SaveWidgetInput) => Promise<SaveOutcome>;
  onClose: () => void;
}
