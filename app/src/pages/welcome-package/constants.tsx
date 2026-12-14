import { Rocket, Shield, Database, Layers, Zap, Users } from 'lucide-react';
import type { WelcomeResource, WelcomeFocusPoint } from './types';

export const resources: WelcomeResource[] = [
  {
    title: 'Global Terminal',
    url: 'https://www.mindlight.studio',
    desc: 'The mission-control interface for the philanthropy sector. Real-time data, global visibility.',
    icon: <Rocket className="w-6 h-6" />,
    color: '#D4AF37',
    tag: 'PRODUCTION',
  },
  {
    title: 'Design Lab',
    url: '/showcase',
    desc: 'Our living atomic design system. Every molecule, component, and animation audited.',
    icon: <Layers className="w-6 h-6" />,
    color: '#7EB5A6',
    tag: 'SHOWCASE',
  },
  {
    title: 'Intelligence Core',
    url: 'https://supabase.com/dashboard/project/zdcbqrqriawuutsbambd',
    desc: 'The architectural backbone. Auth, real-time sync, and agentic workflows.',
    icon: <Database className="w-6 h-6" />,
    color: '#3ECF8E',
    tag: 'SUPABASE',
  },
];

export const focusPoints: WelcomeFocusPoint[] = [
  {
    label: 'IDENTITY',
    title: 'Unified Vision',
    desc: 'Align your @mindlight.studio identity. We build with one voice.',
    icon: <Users className="w-4 h-4" />,
  },
  {
    label: 'PROTOCOL',
    title: 'Security First',
    desc: 'Review the AI Governance protocols. Transparency is our default.',
    icon: <Shield className="w-4 h-4" />,
  },
  {
    label: 'SPEED',
    title: 'Agentic Flow',
    desc: 'Join the Phil AI training loop. We automate the mundane to focus on the human.',
    icon: <Zap className="w-4 h-4" />,
  },
];
