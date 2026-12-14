import { useMemo } from 'react';
import type { PhilWorkspaceShellProps } from '../philWorkspaceShellTypes';
import type {
  CampaignLaunchDraft,
  PhilCanvasContext,
  PhilIntakeFormV1,
  PhilMessage,
} from '../types';
import { shouldShowPhilCampaignComposerGuidance } from '../utils/shouldShowPhilCampaignComposerGuidance';

type CanvasSlice = {
  intakeForm: PhilIntakeFormV1 | null;
  campaignDraft: CampaignLaunchDraft | null;
};

export function useCampaignComposerGuidance(args: {
  isReadOnlySharedThread: boolean;
  canvasState: CanvasSlice;
  canvasContext: PhilCanvasContext;
  messages: PhilMessage[];
  activePhilModeKey: PhilWorkspaceShellProps['activePhilModeKey'];
  programWorkspaceProgramId: PhilWorkspaceShellProps['programWorkspaceProgramId'];
}): boolean {
  return useMemo(
    () =>
      shouldShowPhilCampaignComposerGuidance({
        readOnlySharedThread: args.isReadOnlySharedThread,
        canvasState: {
          intakeForm: args.canvasState.intakeForm,
          campaignDraft: args.canvasState.campaignDraft,
        },
        canvasContext: args.canvasContext,
        messages: args.messages,
        activePhilModeKey: args.activePhilModeKey,
        programWorkspaceProgramId: args.programWorkspaceProgramId ?? null,
      }),
    [
      args.isReadOnlySharedThread,
      args.activePhilModeKey,
      args.programWorkspaceProgramId,
      args.canvasState.intakeForm,
      args.canvasState.campaignDraft,
      args.canvasContext,
      args.messages,
    ],
  );
}
