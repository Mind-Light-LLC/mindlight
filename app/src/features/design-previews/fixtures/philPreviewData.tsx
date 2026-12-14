import React, { createContext, useContext, useMemo, useState } from 'react';

export type PhilPreviewRole = 'admin' | 'member';

export interface PhilConnectionDoor {
  readonly id: string;
  readonly name: string;
  readonly category: 'platform' | 'agent';
  readonly detail: string;
  readonly enabled: boolean;
}

export interface PhilChatThreadPreview {
  readonly id: string;
  readonly title: string;
  readonly preview: string;
  readonly channel: 'Workspace' | 'iMessage' | 'SMS';
  readonly when: string;
  readonly operating: boolean;
  readonly liveStep?: string;
}

export interface PhilTabPreviewState {
  readonly role: PhilPreviewRole;
  readonly paused: boolean;
  readonly ceiling: 'Suggest' | 'Approve' | 'Auto';
  readonly connections: readonly PhilConnectionDoor[];
  readonly chats: readonly PhilChatThreadPreview[];
  readonly toggleConnection: (id: string) => void;
  readonly togglePaused: () => void;
  readonly setCeiling: (next: 'Suggest' | 'Approve' | 'Auto') => void;
  readonly stopChatOperation: (id: string) => void;
}

const INITIAL_CONNECTIONS: readonly PhilConnectionDoor[] = [
  {
    id: 'conn-workspace',
    name: 'Workspace web & voice',
    category: 'platform',
    detail: 'All 9 active seats · Grounded citations & Side Portal reports',
    enabled: true,
  },
  {
    id: 'conn-imessage-sms',
    name: 'iMessage, SMS & WhatsApp field lines',
    category: 'platform',
    detail: '4 verified staff phones · 2 program lines · Web verification for important tasks',
    enabled: true,
  },
  {
    id: 'conn-mcp-agents',
    name: 'Outside agents via MCP (Claude & Copilot)',
    category: 'agent',
    detail: '2 live keys · Read permitted record + Stage writes to Needs you (never direct write)',
    enabled: true,
  },
  {
    id: 'conn-slack-webhooks',
    name: 'Slack & signed outbound event feeds',
    category: 'platform',
    detail: '#grants-ops channel · Grant deadline & approval notifications',
    enabled: true,
  },
];

const INITIAL_CHATS: readonly PhilChatThreadPreview[] = [
  {
    id: 'chat-nofo-operating',
    title: 'HUD Continuum FY27 NOFO eligibility & match check',
    preview:
      'Operating now: Indexing 318-page NOFO PDF (p. 194/318) and staging 25% match checklist to Grants',
    channel: 'Workspace',
    when: 'Operating · Step 2 of 3',
    operating: true,
    liveStep: 'Reading Section IV.B match rules (page 194 of 318)',
  },
  {
    id: 'chat-pantry-operating',
    title: 'Reconcile Q4 Mobile Pantry Excel roster with Programs',
    preview:
      'Operating now: Cross-checking 1,840 rows in Q4-Donor-and-Pantry-Intake.csv for duplicate households',
    channel: 'Workspace',
    when: 'Operating · 78%',
    operating: true,
    liveStep: 'Deduplicating 1,840 intake rows before staging summary',
  },
  {
    id: 'chat-alameda-report',
    title: 'Draft Alameda County Q4 food security report narrative',
    preview:
      'Phil: Drafted 3-page report in Side Portal citing 48,200 Q4 meals and FY25 Audited Financials p. 4.',
    channel: 'Workspace',
    when: 'Today, 12:48 PM',
    operating: false,
  },
  {
    id: 'chat-sms-coldchain',
    title: 'How much remains in the Sunlight restricted cold-chain fund?',
    preview:
      'Phil: $38,450 unspent of $100,000 award as of Dec 10 QuickBooks sync. Next report due Feb 1.',
    channel: 'iMessage',
    when: 'Yesterday, 4:15 PM',
    operating: false,
  },
];

const PhilTabPreviewContext = createContext<PhilTabPreviewState>({
  role: 'admin',
  paused: false,
  ceiling: 'Approve',
  connections: INITIAL_CONNECTIONS,
  chats: INITIAL_CHATS,
  toggleConnection: () => undefined,
  togglePaused: () => undefined,
  setCeiling: () => undefined,
  stopChatOperation: () => undefined,
});

export function PhilTabPreviewProvider({
  role,
  children,
}: {
  readonly role: PhilPreviewRole;
  readonly children: React.ReactNode;
}) {
  const [paused, setPaused] = useState(false);
  const [ceiling, setCeiling] = useState<'Suggest' | 'Approve' | 'Auto'>('Approve');
  const [connections, setConnections] =
    useState<readonly PhilConnectionDoor[]>(INITIAL_CONNECTIONS);
  const [chats, setChats] = useState<readonly PhilChatThreadPreview[]>(INITIAL_CHATS);

  const value = useMemo<PhilTabPreviewState>(
    () => ({
      role,
      paused,
      ceiling,
      connections,
      chats,
      toggleConnection: (id: string) => {
        if (role !== 'admin') return;
        setConnections((prev) =>
          prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)),
        );
      },
      togglePaused: () => {
        if (role !== 'admin') return;
        setPaused((v) => !v);
      },
      setCeiling: (next) => {
        if (role !== 'admin') return;
        setCeiling(next);
      },
      stopChatOperation: (id: string) => {
        setChats((prev) =>
          prev.map((c) =>
            c.id === id
              ? { ...c, operating: false, when: 'Paused just now', liveStep: undefined }
              : c,
          ),
        );
      },
    }),
    [ceiling, chats, connections, paused, role],
  );

  return <PhilTabPreviewContext.Provider value={value}>{children}</PhilTabPreviewContext.Provider>;
}

export const usePhilTabPreview = () => useContext(PhilTabPreviewContext);
