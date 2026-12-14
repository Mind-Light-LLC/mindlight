// Format currency
export const formatCurrency = (value) => {
  if (!value) return '';
  const num = parseFloat(value.toString().replace(/[^0-9.]/g, ''));
  if (isNaN(num)) return '';
  return new Intl.NumberFormat('en-US').format(num);
};

export const parseCurrency = (value) => {
  return value.toString().replace(/[^0-9.]/g, '');
};

export const CAMPAIGN_TYPES = [
  {
    id: 'annual-fund',
    label: 'Annual Fund',
    description: 'General operations & unrestricted giving',
    icon: '🎯',
    color: '#22c55e',
  },
  {
    id: 'program',
    label: 'Program-Specific',
    description: 'Targeted program funding',
    icon: '📊',
    color: '#3b82f6',
  },
  {
    id: 'capital',
    label: 'Capital Campaign',
    description: 'Infrastructure & major improvements',
    icon: '🏗️',
    color: '#8b5cf6',
  },
  {
    id: 'emergency',
    label: 'Emergency',
    description: 'Crisis response & urgent needs',
    icon: '🚨',
    color: '#ef4444',
  },
  {
    id: 'event',
    label: 'Event-Based',
    description: 'Gala, walk-a-thon, or special event',
    icon: '🎉',
    color: '#f59e0b',
  },
  {
    id: 'endowment',
    label: 'Endowment Building',
    description: 'Long-term sustainability & permanent funds',
    icon: '🏦',
    color: '#7c3aed',
  },
  {
    id: 'equipment',
    label: 'Equipment & Tech',
    description: 'Specific equipment, technology, or vehicle purchases',
    icon: '💻',
    color: '#06b6d4',
  },
  {
    id: 'matching',
    label: 'Matching Grant',
    description: 'Leveraged giving with matching funds',
    icon: '⚡',
    color: '#f97316',
  },
  {
    id: 'scholarship',
    label: 'Scholarship Fund',
    description: 'Educational support & student aid',
    icon: '🎓',
    color: '#0284c7',
  },
  {
    id: 'multi-year',
    label: 'Multi-Year Initiative',
    description: 'Sustained 3-5 year program funding',
    icon: '📅',
    color: '#4f46e5',
  },
];

export const PRE_LAUNCH_CHECKLIST = [
  {
    id: 'case_statement',
    title: 'Complete Case Statement',
    description: 'Clear, compelling explanation of why this campaign matters',
    category: 'planning',
  },
  {
    id: 'budget',
    title: 'Finalize Budget',
    description: 'Detailed breakdown of how funds will be used',
    category: 'planning',
  },
  {
    id: 'marketing',
    title: 'Marketing Materials',
    description: 'Graphics, copy, and promotional content ready',
    category: 'marketing',
  },
  {
    id: 'donor_prospects',
    title: 'Identify Major Donor Prospects',
    description: 'List of potential leadership gift donors',
    category: 'fundraising',
  },
  {
    id: 'gift_levels',
    title: 'Set Gift Levels',
    description: 'Tiered giving options and naming rights',
    category: 'fundraising',
  },
  {
    id: 'impact_metrics',
    title: 'Define Impact Metrics',
    description: "How you'll measure and report success",
    category: 'reporting',
  },
  {
    id: 'reporting_schedule',
    title: 'Establish Reporting Schedule',
    description: "When and how often you'll update donors",
    category: 'reporting',
  },
  {
    id: 'team_training',
    title: 'Team Training',
    description: 'Ensure staff understands campaign goals and messaging',
    category: 'team',
  },
];

export const REPORTING_MILESTONES = {
  weekly: [
    { percentage: 25, title: 'First Week Pulse' },
    { percentage: 50, title: 'Mid-Sprint Update' },
    { percentage: 75, title: 'Final Week Countdown' },
    { percentage: 100, title: 'Weekly Campaign Wrap' },
  ],
  monthly: [
    { percentage: 25, title: 'Month 1 Progress' },
    { percentage: 50, title: 'Mid-Campaign Review' },
    { percentage: 75, title: 'Final Month Push' },
    { percentage: 100, title: 'Monthly Impact Summary' },
  ],
  quarterly: [
    { percentage: 25, title: 'First Quarter Review' },
    { percentage: 50, title: 'Mid-Year Progress' },
    { percentage: 75, title: 'Third Quarter Traction' },
    { percentage: 100, title: 'Final Impact Report' },
  ],
};
