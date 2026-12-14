/** Light, airy surfaces aligned with dashboard tokens (--gold-tint-*, --color-purple-light, vellum). */
export type AiryPalette = {
  wrapBg: string;
  border: string;
  hoverBg: string;
  chevron: string;
  labelColor: string;
  summaryColor: string;
  detailColor: string;
  expandedBg: string;
  meterTrack: string;
};

export const METER = {
  phil: '#7c3aed',
  grants: '#b45309',
  pdf: '#be185d',
  storage: '#0284c7',
} as const;

export const PENDING_AIRY = {
  info: {
    wrapBg: 'linear-gradient(180deg, rgba(245,245,240,0.96) 0%, rgba(255,255,255,0.92) 100%)',
    border: '1px solid rgba(212, 175, 55, 0.16)',
    hoverBg: 'rgba(212, 175, 55, 0.08)',
    chevron: '#a16207',
    labelColor: '#3f3f46',
    summaryColor: '#57534e',
    detailColor: '#64748b',
    expandedBg: 'rgba(255, 255, 255, 0.78)',
    meterTrack: 'linear-gradient(180deg, rgba(212,175,55,0.1), rgba(212,175,55,0.04))',
  },
  sage: {
    wrapBg: 'linear-gradient(135deg, rgba(236, 253, 245, 0.88), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(16, 185, 129, 0.14)',
    hoverBg: 'rgba(16, 185, 129, 0.07)',
    chevron: '#059669',
    labelColor: '#14532d',
    summaryColor: '#166534',
    detailColor: '#4b5563',
    expandedBg: 'rgba(240, 253, 244, 0.65)',
    meterTrack: 'linear-gradient(180deg, rgba(16,185,129,0.12), rgba(16,185,129,0.04))',
  },
  sky: {
    wrapBg: 'linear-gradient(135deg, rgba(239, 246, 255, 0.9), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(59, 130, 246, 0.14)',
    hoverBg: 'rgba(59, 130, 246, 0.06)',
    chevron: '#2563eb',
    labelColor: '#1e3a8a',
    summaryColor: '#1d4ed8',
    detailColor: '#64748b',
    expandedBg: 'rgba(224, 242, 254, 0.5)',
    meterTrack: 'linear-gradient(180deg, rgba(59,130,246,0.12), rgba(59,130,246,0.04))',
  },
  mint: {
    wrapBg: 'linear-gradient(135deg, rgba(240, 253, 250, 0.9), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(20, 184, 166, 0.14)',
    hoverBg: 'rgba(20, 184, 166, 0.07)',
    chevron: '#0d9488',
    labelColor: '#134e4a',
    summaryColor: '#0f766e',
    detailColor: '#64748b',
    expandedBg: 'rgba(204, 251, 241, 0.45)',
    meterTrack: 'linear-gradient(180deg, rgba(20,184,166,0.12), rgba(20,184,166,0.04))',
  },
  gold: {
    wrapBg: 'linear-gradient(135deg, rgba(255, 251, 235, 0.95), rgba(255, 255, 255, 0.92))',
    border: '1px solid rgba(212, 175, 55, 0.2)',
    hoverBg: 'rgba(212, 175, 55, 0.1)',
    chevron: '#b45309',
    labelColor: '#713f12',
    summaryColor: '#854d0e',
    detailColor: '#64748b',
    expandedBg: 'rgba(254, 243, 199, 0.35)',
    meterTrack: 'linear-gradient(180deg, rgba(212,175,55,0.14), rgba(212,175,55,0.05))',
  },
  phil: {
    wrapBg: 'linear-gradient(135deg, rgba(245, 243, 255, 0.95), rgba(255, 255, 255, 0.9))',
    border: '1px solid rgba(139, 92, 246, 0.18)',
    hoverBg: 'rgba(139, 92, 246, 0.07)',
    chevron: '#7c3aed',
    labelColor: '#4c1d95',
    summaryColor: '#5b21b6',
    detailColor: '#64748b',
    expandedBg: 'linear-gradient(180deg, rgba(237, 233, 254, 0.75), rgba(255,255,255,0.55))',
    meterTrack: 'linear-gradient(180deg, rgba(139,92,246,0.14), rgba(139,92,246,0.05))',
  },
  philPersonal: {
    wrapBg: 'linear-gradient(135deg, rgba(238, 242, 255, 0.94), rgba(250, 245, 255, 0.9))',
    border: '1px solid rgba(99, 102, 241, 0.22)',
    hoverBg: 'rgba(99, 102, 241, 0.08)',
    chevron: '#4f46e5',
    labelColor: '#312e81',
    summaryColor: '#4338ca',
    detailColor: '#64748b',
    expandedBg: 'linear-gradient(180deg, rgba(224, 231, 255, 0.65), rgba(255,255,255,0.6))',
    meterTrack: 'linear-gradient(180deg, rgba(99,102,241,0.14), rgba(99,102,241,0.05))',
  },
  amber: {
    wrapBg: 'linear-gradient(135deg, rgba(255, 251, 235, 0.92), rgba(255, 255, 255, 0.92))',
    border: '1px solid rgba(245, 158, 11, 0.18)',
    hoverBg: 'rgba(245, 158, 11, 0.08)',
    chevron: '#d97706',
    labelColor: '#78350f',
    summaryColor: '#b45309',
    detailColor: '#64748b',
    expandedBg: 'rgba(254, 243, 199, 0.4)',
    meterTrack: 'linear-gradient(180deg, rgba(245,158,11,0.14), rgba(245,158,11,0.05))',
  },
  rose: {
    wrapBg: 'linear-gradient(135deg, rgba(253, 242, 248, 0.92), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(219, 39, 119, 0.14)',
    hoverBg: 'rgba(219, 39, 119, 0.06)',
    chevron: '#be185d',
    labelColor: '#831843',
    summaryColor: '#9d174d',
    detailColor: '#64748b',
    expandedBg: 'rgba(252, 231, 243, 0.55)',
    meterTrack: 'linear-gradient(180deg, rgba(219,39,119,0.12), rgba(219,39,119,0.04))',
  },
  ocean: {
    wrapBg: 'linear-gradient(135deg, rgba(240, 249, 255, 0.92), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(14, 165, 233, 0.18)',
    hoverBg: 'rgba(14, 165, 233, 0.07)',
    chevron: '#0284c7',
    labelColor: '#0c4a6e',
    summaryColor: '#0369a1',
    detailColor: '#64748b',
    expandedBg: 'rgba(224, 242, 254, 0.5)',
    meterTrack: 'linear-gradient(180deg, rgba(14,165,233,0.12), rgba(14,165,233,0.04))',
  },
  slate: {
    wrapBg: 'linear-gradient(135deg, rgba(241, 245, 249, 0.92), rgba(255, 255, 255, 0.94))',
    border: '1px solid rgba(100, 116, 139, 0.16)',
    hoverBg: 'rgba(100, 116, 139, 0.07)',
    chevron: '#475569',
    labelColor: '#1e293b',
    summaryColor: '#334155',
    detailColor: '#64748b',
    expandedBg: 'rgba(226, 232, 240, 0.45)',
    meterTrack: 'linear-gradient(180deg, rgba(100,116,139,0.12), rgba(100,116,139,0.04))',
  },
} satisfies Record<string, AiryPalette>;

export const cardShell = {
  borderRadius: 18,
  border: '1px solid rgba(28, 23, 15, 0.07)',
  boxShadow: '0 4px 24px rgba(18, 16, 12, 0.06)',
} as const;
