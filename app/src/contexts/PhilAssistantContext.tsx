import React, { createContext, useState } from 'react';

/**
 * PhilAssistantContext provides a persistent state for the Phil AI assistant
 * that survives unmounting when switching between dashboard tabs.
 */

interface ThinkingState {
  isActive: boolean;
  currentStep: string;
  logs: string[];
  isExpanded: boolean;
  phase: 'thinking' | 'searching' | 'reasoning';
}

interface PhilAssistantInstanceState {
  messages: any[];
  input: string;
  attachment: File | null;
  isTyping: boolean;
  thinkingState: ThinkingState;
  eventDraft: any;
  showAddressLocator: boolean;
  addressSearch: string;
  taskState: any;
  activeArtifact: any;
}

interface PhilAssistantContextType {
  instances: Record<string, PhilAssistantInstanceState>;
  setInstanceState: (key: string, state: Partial<PhilAssistantInstanceState>) => void;
  resetInstanceState: (key: string) => void;
}

const initialThinkingState: ThinkingState = {
  isActive: false,
  currentStep: '',
  logs: [],
  isExpanded: false,
  phase: 'thinking',
};

const getInitialInstanceState = (): PhilAssistantInstanceState => ({
  messages: [],
  input: '',
  attachment: null,
  isTyping: false,
  thinkingState: initialThinkingState,
  eventDraft: null,
  showAddressLocator: false,
  addressSearch: '',
  taskState: null,
  activeArtifact: null,
});

const PhilAssistantContext = createContext<PhilAssistantContextType | undefined>(undefined);

export const PhilAssistantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [instances, setInstances] = useState<Record<string, PhilAssistantInstanceState>>({});

  const setInstanceState = (key: string, newState: Partial<PhilAssistantInstanceState>) => {
    setInstances((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || getInitialInstanceState()),
        ...newState,
      },
    }));
  };

  const resetInstanceState = (key: string) => {
    setInstances((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  return (
    <PhilAssistantContext.Provider value={{ instances, setInstanceState, resetInstanceState }}>
      {children}
    </PhilAssistantContext.Provider>
  );
};
