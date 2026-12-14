import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';
export const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

export const formatTime = (d) =>
  new Date(d).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

export const getStatusColor = (status) => {
  switch (status) {
    case 'completed':
      return { bg: T.successSoft, text: T.success };
    case 'pending':
      return { bg: 'rgba(245, 158, 11, 0.1)', text: T.warning };
    case 'refunded':
      return { bg: 'rgba(239, 68, 68, 0.1)', text: T.danger };
    default:
      return { bg: 'rgba(156, 163, 175, 0.1)', text: T.muted };
  }
};

export const getCheckInColor = (status) => {
  switch (status) {
    case 'checked_in':
      return { bg: T.successSoft, text: T.success };
    default:
      return { bg: 'rgba(156, 163, 175, 0.08)', text: T.muted };
  }
};
