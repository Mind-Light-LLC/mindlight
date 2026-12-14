import { createContext, useContext, type ReactNode } from 'react';
import type { PhilNotice } from '@api';
import type { PhilInboxState } from './usePhilInbox';
import type { PhilNotifyPrefsState } from './usePhilNotifyPrefs';

export interface InboxCardContextValue {
  readonly inbox: PhilInboxState;
  readonly prefsState: PhilNotifyPrefsState;
  readonly onOpenNotice?: (notice: PhilNotice) => void;
  readonly now: () => Date;
}

const DEFAULT_INBOX: PhilInboxState = {
  notices: [],
  unread: 0,
  loading: false,
  error: false,
  ready: false,
  scope: '',
  setRead: async () => undefined,
  markAllRead: async () => undefined,
};

const DEFAULT_PREFS: PhilNotifyPrefsState = {
  prefs: null,
  loading: false,
  loadError: false,
  saving: false,
  saveError: null,
  save: async () => false,
};

const InboxCardContext = createContext<InboxCardContextValue>({
  inbox: DEFAULT_INBOX,
  prefsState: DEFAULT_PREFS,
  now: () => new Date(),
});

export function InboxCardProvider({
  value,
  children,
}: {
  value: InboxCardContextValue;
  children: ReactNode;
}) {
  return <InboxCardContext.Provider value={value}>{children}</InboxCardContext.Provider>;
}

export function useInboxCardContext(): InboxCardContextValue {
  return useContext(InboxCardContext);
}
