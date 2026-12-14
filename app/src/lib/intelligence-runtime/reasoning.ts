const getReasoningLabel = (assistantKey?: string | null, capabilityKey?: string | null) => {
  if (capabilityKey?.startsWith('grants')) return 'Reviewing grant context and fit';
  if (capabilityKey?.startsWith('campaigns')) return 'Reviewing campaign strategy and assets';
  if (capabilityKey?.startsWith('volunteers')) return 'Reviewing volunteer operations and intake';
  if (capabilityKey?.startsWith('finance')) return 'Reviewing financial context and approval paths';
  if (capabilityKey?.startsWith('team') || assistantKey === 'team') {
    return 'Reviewing team structure and responsibilities';
  }
  if (assistantKey === 'events') return 'Reviewing event planning context';
  if (assistantKey === 'campaigns') return 'Reviewing campaign planning context';
  return 'Reviewing your nonprofit context';
};

export const buildReasoningSummary = ({
  assistantKey,
  capabilityKey,
  memoryBundle,
  approvalRoute,
  contextAssets = [],
  taskState,
  workflowTrace = [],
  calculationResults = [],
  memoryPromotions = [],
  missingData = [],
  draftAction = null,
}: {
  assistantKey?: string | null;
  capabilityKey?: string | null;
  memoryBundle?: any;
  approvalRoute?: any;
  contextAssets?: any[];
  taskState?: any;
  workflowTrace?: any[];
  calculationResults?: any[];
  memoryPromotions?: any[];
  missingData?: any[];
  draftAction?: any;
}) => {
  const bullets = [];

  if (
    memoryBundle?.entries?.some((entry: any) => entry.structured_payload?.kind === 'user_profile')
  ) {
    bullets.push('I reflected your communication style and response preferences.');
  }
  if (
    memoryBundle?.entries?.some((entry: any) => entry.structured_payload?.kind === 'member_context')
  ) {
    bullets.push('I grounded this in your role and how you support the nonprofit.');
  }
  if (memoryBundle?.entries?.some((entry: any) => entry.memory_type === 'org')) {
    bullets.push('I checked your team structure, ownership, and escalation context.');
  }
  if ((contextAssets || []).length > 0) {
    bullets.push(
      `I reviewed ${contextAssets.length} uploaded context source${contextAssets.length === 1 ? '' : 's'} tied to this task.`,
    );
  }
  if (taskState?.title || taskState?.goal) {
    bullets.push(`I kept this aligned to the active task: ${taskState.title || taskState.goal}.`);
  }
  if (approvalRoute?.approver?.position?.title || approvalRoute?.owner?.position?.title) {
    bullets.push(
      `I checked the approval route through ${approvalRoute.approver?.position?.title || approvalRoute.owner?.position?.title}.`,
    );
  }

  const checkedItems = [
    ...bullets,
    ...workflowTrace
      .filter((entry: any) => entry?.stage && entry?.detail)
      .slice(0, 3)
      .map((entry: any) => entry.detail),
  ];

  const calculatedItems = calculationResults
    .filter((metric: any) => metric?.verified)
    .slice(0, 6)
    .map((metric: any) => {
      const value =
        metric?.unit === 'usd'
          ? `$${Number(metric.value || 0).toLocaleString()}`
          : metric?.unit === 'percent'
            ? `${metric.value}%`
            : `${metric.value} ${String(metric?.unit || '').replace(/_/g, ' ')}`.trim();
      return `${metric.label}: ${value}.`;
    });

  const rememberedItems = memoryPromotions
    .slice(0, 4)
    .map((promotion: any) => promotion?.content)
    .filter(Boolean);

  const approvalItems = [];
  if (draftAction?.title) {
    approvalItems.push(`Draft action prepared: ${draftAction.title}.`);
  }
  if (approvalRoute?.approver?.position?.title || approvalRoute?.owner?.position?.title) {
    approvalItems.push(
      `Approval route: ${approvalRoute.approver?.position?.title || approvalRoute.owner?.position?.title}.`,
    );
  }

  const missingItems = missingData
    .slice(0, 5)
    .map((item: any) => item?.message)
    .filter(Boolean);

  return {
    title: workflowTrace.length > 0 ? 'How I worked through this' : 'What I checked',
    summary: getReasoningLabel(assistantKey, capabilityKey),
    bullets:
      bullets.length > 0
        ? bullets
        : [
            'I grounded this answer in your current nonprofit context and the active assistant scope.',
          ],
    sections: [
      {
        key: 'checked',
        title: 'What I checked',
        items:
          checkedItems.length > 0
            ? checkedItems
            : ['I grounded this in your current nonprofit context and assistant scope.'],
      },
      {
        key: 'calculated',
        title: 'What I calculated',
        items:
          calculatedItems.length > 0
            ? calculatedItems
            : ['No verified calculations were required for this response.'],
      },
      {
        key: 'remembered',
        title: 'What I remembered',
        items:
          rememberedItems.length > 0
            ? rememberedItems
            : ['I stayed anchored to your active task and recent conversation context.'],
      },
      {
        key: 'approval',
        title: 'What needs approval',
        items:
          approvalItems.length > 0
            ? approvalItems
            : ['This response did not require a draft action or approval handoff.'],
      },
      {
        key: 'missing',
        title: "What's missing",
        items:
          missingItems.length > 0
            ? missingItems
            : ['I had enough verified context for the calculations I chose to run.'],
      },
    ],
  };
};
