import { useEffect } from 'react';
import { consumePhilUiActionHandoff, PHIL_UI_ACTION_EVENT } from '@features/phil';

export interface UseProgramPhilActionHandoffProps {
  setActiveTab: (tab: string) => void;
  setEditingProgram: (program: Record<string, unknown> | null) => void;
  setSeedProgram: (seed: Record<string, unknown> | null) => void;
  setWizardOpen: (open: boolean) => void;
}

export const useProgramPhilActionHandoff = ({
  setActiveTab,
  setEditingProgram,
  setSeedProgram,
  setWizardOpen,
}: UseProgramPhilActionHandoffProps): void => {
  useEffect(() => {
    const openFromPhilAction = (action: Record<string, unknown> | null | undefined) => {
      if (action?.type !== 'open_creation_flow' || action?.entityKind !== 'program') return;
      setActiveTab('directory');
      setEditingProgram(null);
      setSeedProgram((action.prefill as Record<string, unknown>) || null);
      setWizardOpen(true);
    };

    const pendingAction = consumePhilUiActionHandoff(
      (action) => action.type === 'open_creation_flow' && action.entityKind === 'program',
    );
    if (pendingAction) openFromPhilAction(pendingAction);

    const handlePhilUiAction = (event: Event) => {
      const customEvent = event as CustomEvent<{ action?: Record<string, unknown> }>;
      openFromPhilAction(customEvent.detail?.action);
    };

    window.addEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
    return () => window.removeEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
  }, [setActiveTab, setEditingProgram, setSeedProgram, setWizardOpen]);
};
