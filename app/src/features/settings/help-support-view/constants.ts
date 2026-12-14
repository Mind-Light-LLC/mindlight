import { BookOpen, FileText, Lightbulb, Video } from 'lucide-react';

export const FAQ_ITEMS = [
  {
    q: 'How does the grant matching algorithm work?',
    a: "Our proprietary system cross-references your nonprofit's mission, location, budget, and focus areas against thousands of government and foundation grant opportunities updated daily. Phil AI then ranks them by fit score so you can prioritize applications.",
  },
  {
    q: 'Can I connect my bank account for financial tracking?',
    a: 'Yes — Pro plan users can securely connect their bank via Plaid integration. Mind Light uses encrypted connections and read-only access to import transactions for the Financial Management dashboard.',
  },
  {
    q: 'How do I set up my organization on the discovery map?',
    a: 'Sign in at mindlight.studio, open Create your workspace in the in-app guide under Getting Started, and connect your organization. Public records pre-fill much of your profile; you can refine listing, donations, and dashboard settings from there.',
  },
  {
    q: "What's the difference between Free and Pro plans?",
    a: 'Free gets you a map listing and basic grant matching. Pro unlocks Financial Management, AI grant writer, Donor Intelligence CRM, campaign tools, and priority support — everything you need to run your nonprofit efficiently.',
  },
  {
    q: 'How does Phil AI protect our data?',
    a: 'Phil never trains on your data: no model learns from your workspace, and nothing about your organization is baked into one. Phil does keep a durable memory of operational facts drawn from your conversations, which you can review, correct, or forget under Knowledge Hub > Memories. Your financial and donor data stays encrypted at rest and in transit through Supabase with Row Level Security.',
  },
  {
    q: 'Can multiple team members use the dashboard?',
    a: 'Absolutely. You can invite team members with role-based access — Founder, Admin, Editor, or Viewer — each with appropriate permissions so your team can collaborate without compromising sensitive data.',
  },
];

export const RESOURCE_LINKS = [
  {
    icon: BookOpen,
    title: 'Getting Started Guide',
    description: 'A walkthrough of your dashboard and key features',
    color: '#3498DB',
    url: '#',
  },
  {
    icon: Video,
    title: 'Video Tutorials',
    description: 'Step-by-step video guides for each module',
    color: '#EF4444',
    url: '#',
  },
  {
    icon: FileText,
    title: 'API Documentation',
    description: 'For developers building on Mind Light',
    color: '#64748B',
    url: '#',
    badge: 'PRO',
  },
  {
    icon: Lightbulb,
    title: 'Best Practices',
    description: 'Grant writing tips, fundraising strategies & more',
    color: '#F59E0B',
    url: '#',
  },
];
