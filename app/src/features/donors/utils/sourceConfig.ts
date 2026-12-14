import {
  Cloud,
  CreditCard,
  FileSpreadsheet,
  PenTool,
  Users,
  Leaf,
  Wallet,
  Gift,
  HeartHandshake,
  Box,
  Sparkles,
  Calculator,
  type LucideIcon,
} from 'lucide-react';

/**
 * Visual attribution for a donor/gift source. Every connected donor tool (native
 * portal, payment processor, CRM, accounting sync, or an `integration_connectors`
 * connector) resolves to one of these so the CRM source badges and the inflow
 * chart render "where funds come in from" consistently. This is additive
 * metadata only: no source is fabricated, and an unrecognized source falls back
 * to the Mind Light attribution.
 */
export interface SourceConfig {
  label: string;
  color: string;
  icon: LucideIcon;
  bg: string;
}

const GIVEBUTTER_SOURCE: SourceConfig = {
  label: 'Givebutter',
  color: '#EF5A3C',
  icon: Gift,
  bg: 'rgba(239,90,60,0.08)',
};

export const SOURCE_CONFIG: Record<string, SourceConfig> = {
  salesforce: { label: 'Salesforce', color: '#00A1E0', icon: Cloud, bg: 'rgba(0,161,224,0.08)' },
  stripe: { label: 'Stripe', color: '#635BFF', icon: CreditCard, bg: 'rgba(99,91,255,0.08)' },
  paypal: { label: 'PayPal', color: '#003087', icon: Wallet, bg: 'rgba(0,48,135,0.08)' },
  givebutter: GIVEBUTTER_SOURCE,
  'givebutter-crm': GIVEBUTTER_SOURCE,
  givebutter_crm: GIVEBUTTER_SOURCE,
  zeffy: { label: 'Zeffy', color: '#FF375E', icon: HeartHandshake, bg: 'rgba(255,55,94,0.08)' },
  donorbox: { label: 'Donorbox', color: '#2E9E5B', icon: Box, bg: 'rgba(46,158,91,0.08)' },
  classy: { label: 'Classy', color: '#0E76BC', icon: Sparkles, bg: 'rgba(14,118,188,0.08)' },
  quickbooks: {
    label: 'QuickBooks',
    color: '#2CA01C',
    icon: Calculator,
    bg: 'rgba(44,160,28,0.08)',
  },
  little_green_light: {
    label: 'Little Green Light',
    color: '#66BB6A',
    icon: Leaf,
    bg: 'rgba(102,187,106,0.08)',
  },
  csv_import: {
    label: 'CSV Import',
    color: '#10b981',
    icon: FileSpreadsheet,
    bg: 'rgba(16,185,129,0.08)',
  },
  manual: { label: 'Manual', color: '#f59e0b', icon: PenTool, bg: 'rgba(245,158,11,0.08)' },
  mindlight: { label: 'Mind Light', color: '#D4AF37', icon: Users, bg: 'rgba(212,175,55,0.08)' },
};

/**
 * Resolve a source string (a stored donation source, a provider slug, or a
 * connector-derived value such as "connector:givebutter") to its attribution.
 * Matching is substring-based and case-insensitive so labels, slugs, and
 * connector-prefixed values all resolve. Unknown sources fall back to Mind Light.
 */
export const getSourceConfig = (source?: string | null): SourceConfig => {
  if (!source) return SOURCE_CONFIG.mindlight;
  // Connector-derived sources may arrive prefixed, e.g. "connector:givebutter".
  const s = source
    .trim()
    .toLowerCase()
    .replace(/^connector[:/]/, '');
  if (!s) return SOURCE_CONFIG.mindlight;
  if (s.includes('salesforce') || s === 'sf') return SOURCE_CONFIG.salesforce;
  if (s.includes('stripe')) return SOURCE_CONFIG.stripe;
  if (s.includes('paypal')) return SOURCE_CONFIG.paypal;
  if (s.includes('givebutter')) return SOURCE_CONFIG.givebutter;
  if (s.includes('zeffy')) return SOURCE_CONFIG.zeffy;
  if (s.includes('donorbox')) return SOURCE_CONFIG.donorbox;
  if (s.includes('classy')) return SOURCE_CONFIG.classy;
  if (s.includes('quickbooks') || s.includes('qbo') || s === 'qb') return SOURCE_CONFIG.quickbooks;
  if (s.includes('green_light') || s.includes('littlegreenlight') || s.includes('lgl'))
    return SOURCE_CONFIG.little_green_light;
  if (s.includes('csv') || s.includes('import')) return SOURCE_CONFIG.csv_import;
  if (s.includes('manual')) return SOURCE_CONFIG.manual;
  return SOURCE_CONFIG.mindlight;
};
