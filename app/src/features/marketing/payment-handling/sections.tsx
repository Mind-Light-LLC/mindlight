import React from 'react';
import { FaShieldAlt, FaChartLine, FaVideo, FaUndo } from 'react-icons/fa';

import type { PaymentMathItem } from './PaymentSection';

interface PaymentSectionData {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  content: string;
  math: PaymentMathItem[];
}

export const sections: PaymentSectionData[] = [
  {
    title: 'SOVEREIGN ROUTING',
    subtitle: 'The 0% Platform Standard',
    icon: <FaShieldAlt size={40} color="#D4AF37" />,
    content:
      "Most platforms take 3-5% of every donation. We take 0.00%. Our 'Sovereign Routing' ensures that your mission receives every cent intended for it.",
    math: [
      { label: 'Platform Fee', value: '0%', description: 'Mind Light charge' },
      {
        label: 'Stripe Processing',
        value: '~2.2% + 30¢',
        description: 'Standard non-profit rate',
      },
      { label: 'Donor Coverage', value: '85%+', description: 'Donors who opt to cover fees' },
    ],
  },
  {
    title: 'OS ECONOMICS',
    subtitle: 'The Light Subscription',
    icon: <FaChartLine size={40} color="#D4AF37" />,
    content:
      'Your subscription powers the infrastructure that saves you thousands in commissions. It&apos;s a transparent rate for unlimited growth.',
    math: [
      {
        label: 'Mind Light Plus',
        value: '$50/mo',
        description: 'Full workspace, unlimited team members',
      },
      {
        label: 'Mind Light Pro',
        value: '$250/mo',
        description: 'Auto mode & expanded capacity, unlimited team',
      },
      { label: 'Enterprise', value: 'Custom', description: 'Reach out for pricing on Calendly' },
      { label: 'Map Visibility', value: 'Free', description: 'Always discovery-ready' },
    ],
  },
  {
    title: 'CINEMATIC SCALING',
    subtitle: 'Production Payments',
    icon: <FaVideo size={40} color="#D4AF37" />,
    content:
      "When you're ready to tell your story at scale, our cinema division handles the production. Payments scale with the complexity of the mission.",
    math: [
      { label: 'Social Clips', value: 'Custom', description: 'Short-form impact' },
      { label: 'Deep Features', value: 'Custom', description: 'Cinematic campaigns' },
      { label: 'Verification', value: 'Free', description: 'Never sold, always earned' },
    ],
  },
  {
    title: 'FAIR EXIT',
    subtitle: 'Refunds & Cancellations',
    icon: <FaUndo size={40} color="#D4AF37" />,
    content:
      'Cancel anytime from Settings with no contracts and no lock-in. First paid subscription? You have a 14-day full money-back guarantee, no questions asked. The complete policy lives in our Terms of Service.',
    math: [
      { label: 'Cancel Anytime', value: 'Self-serve', description: 'Effective at period end' },
      { label: 'Money-Back', value: '14 days', description: 'First subscription, full refund' },
      { label: 'Billing Errors', value: '100%', description: 'Always refunded in full' },
    ],
  },
];
