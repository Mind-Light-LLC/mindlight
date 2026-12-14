import type { StyleFamily } from '@api';

export type BuilderStyleFamily = StyleFamily;

export type TypeStyle = {
  pageBg: string;
  bodyFont: string;
  ink: string;
  muted: string;
  headingWeight: 800 | 200 | 600;
  chartMuted: string;
};

export const TYPE_STYLE_FAMILY: Record<BuilderStyleFamily, TypeStyle> = {
  editorial: {
    pageBg: '#f5f3ef',
    bodyFont: 'Georgia, "Times New Roman", serif',
    ink: '#111',
    muted: '#6b5f52',
    headingWeight: 800,
    chartMuted: 'rgba(0,0,0,0.45)',
  },
  report: {
    pageBg: '#f0f4f8',
    bodyFont: 'system-ui, -apple-system, sans-serif',
    ink: '#0f172a',
    muted: '#64748b',
    headingWeight: 800,
    chartMuted: '#94a3b8',
  },
  modern: {
    pageBg: '#f7f7f5',
    bodyFont: 'system-ui, -apple-system, sans-serif',
    ink: '#111',
    muted: '#737373',
    headingWeight: 800,
    chartMuted: '#a3a3a3',
  },
  signal: {
    pageBg: '#0a0a0a',
    bodyFont: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    ink: '#e5e5e5',
    muted: '#a3a3a3',
    headingWeight: 200,
    chartMuted: '#525252',
  },
  letter: {
    pageBg: '#fffdf5',
    bodyFont: 'Georgia, "Times New Roman", serif',
    ink: '#1c1917',
    muted: '#78716c',
    headingWeight: 600,
    chartMuted: '#a8a29e',
  },
};
