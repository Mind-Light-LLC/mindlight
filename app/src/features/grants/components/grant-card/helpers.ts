import type { GrantCardGrant } from './types';

export const getLegacyMatchColor = (score) => {
  if (score >= 70)
    return {
      bg: 'rgba(34, 197, 94, 0.12)',
      border: 'rgba(34, 197, 94, 0.35)',
      text: '#15803d',
      label: 'STRONG',
    };
  if (score >= 40)
    return {
      bg: 'rgba(212, 175, 55, 0.12)',
      border: 'rgba(212, 175, 55, 0.35)',
      text: '#b45309',
      label: 'MODERATE',
    };
  return {
    bg: 'rgba(107, 114, 128, 0.12)',
    border: 'rgba(107, 114, 128, 0.3)',
    text: '#4b5563',
    label: 'EXPLORE',
  };
};

// Grant type badge config
export const getGrantTypeBadge = (grant: GrantCardGrant) => {
  const type = grant.grant_type || 'federal';
  const badges = {
    federal: {
      label: 'Federal',
      bg: 'rgba(59, 130, 246, 0.08)',
      color: '#1e40af',
      border: 'rgba(59, 130, 246, 0.2)',
    },
    state: {
      label: grant.state ? `${grant.state} State` : 'State',
      bg: 'rgba(168, 85, 247, 0.08)',
      color: '#7c3aed',
      border: 'rgba(168, 85, 247, 0.2)',
    },
    local: {
      label: 'Local',
      bg: 'rgba(34, 197, 94, 0.08)',
      color: '#15803d',
      border: 'rgba(34, 197, 94, 0.2)',
    },
    foundation: {
      label: 'Foundation',
      bg: 'rgba(212, 175, 55, 0.08)',
      color: '#92711a',
      border: 'rgba(212, 175, 55, 0.2)',
    },
    corporate: {
      label: 'Corporate',
      bg: 'rgba(107, 114, 128, 0.08)',
      color: '#374151',
      border: 'rgba(107, 114, 128, 0.2)',
    },
  };
  return badges[type] || badges.federal;
};
