import commandOverviewPreview from '@assets/images/mockups/command_overview.png';
import donorIntelligencePreview from '@assets/images/mockups/donor_intelligence.png';
import type { NavItem, NavDropdownMap } from './types';

export const resolveNavTo = (
  item: NavItem | null | undefined,
  { isNonprofitAdmin, dashboardUrl }: { isNonprofitAdmin?: boolean; dashboardUrl?: string } = {},
) => {
  if (!item) return item;
  if (item.adminTo === 'dashboard') {
    return isNonprofitAdmin ? dashboardUrl : item.to;
  }
  return item.to;
};

export const NAV_DROPDOWNS = {
  platform: {
    id: 'platform',
    label: 'Platform',
    sections: [
      {
        title: 'Operating System',
        items: [
          {
            id: 'impact-crm',
            label: 'Operating System',
            to: '/operating-system',
            adminTo: 'dashboard',
            desc: 'The operating system for social impact',
            requiredCapability: 'feature:impact_crm',
          },
        ],
      },
      {
        title: 'Infrastructure',
        items: [
          {
            id: 'payment-handling',
            label: 'Payment Handling',
            to: '/payment-handling',
            desc: 'Secure fund routing with 0% platform fees.',
            requiredCapability: 'feature:financial_command_center',
          },
          {
            id: 'ai-governance',
            label: 'AI Governance',
            to: '/ai-governance',
            desc: 'Agentic Workflows and Transparency',
          },
        ],
      },
    ],
    preview: {
      image: commandOverviewPreview,
      alt: 'Command Overview',
      caption: 'Built for lean nonprofit teams running funding operations.',
      cta: {
        label: 'Explore the operating system',
        to: '/operating-system',
        adminTo: 'dashboard',
      },
    },
  },
  solutions: {
    id: 'solutions',
    label: 'Solutions',
    sections: [
      {
        title: 'Growth & Discovery',
        items: [
          {
            id: 'donor-intelligence',
            label: 'Donor Intelligence',
            to: '/donor-intelligence',
            desc: 'Intuitive workflows for wealth screening and relationship mapping.',
            requiredCapability: 'feature:impact_crm',
          },
        ],
      },
      {
        title: 'AI & Automation',
        items: [
          {
            id: 'agent-workforce',
            label: 'Meet Phil',
            to: '/meet-phil',
            desc: 'Phil reads, drafts, and waits for your yes before anything leaves.',
          },
          {
            id: 'grant-orchestrator',
            label: 'Grant Orchestrator',
            to: '/grant-orchestrator',
            adminTo: 'dashboard',
            desc: 'AI-powered grant discovery, scoring, and drafting.',
            requiredCapability: 'feature:grant_orchestrator',
          },
        ],
      },
    ],
    preview: {
      image: donorIntelligencePreview,
      alt: 'Donor Intelligence',
      caption: 'Relationship workflows, grant execution, and payments in one operating layer.',
      cta: {
        label: 'Request a Demo',
        to: '/request-demo',
      },
    },
  },
  resources: {
    id: 'resources',
    label: 'Resources',
    sections: [
      {
        title: '',
        items: [
          { id: 'guide', label: 'Guide', to: '/guide' },
          { id: 'blog', label: 'Blog', to: '/resources/blog' },
          { id: 'changelog', label: 'Changelog', to: '/changelog' },
          { id: 'support', label: 'Support', to: '/contact' },
          { id: 'about', label: 'About', to: '/about' },
          { id: 'brand-kit', label: 'Brand Kit', to: '/brand-identity' },
        ],
      },
    ],
  },
};

export const getPermittedNavigation = (
  userCapabilities: string[] = [],
  isAdmin = false,
): NavDropdownMap => {
  if (isAdmin || !userCapabilities || userCapabilities.length === 0) return NAV_DROPDOWNS;

  const permittedDropdowns: NavDropdownMap = {};

  Object.entries(NAV_DROPDOWNS).forEach(([key, dropdown]) => {
    const newSections = [];

    dropdown.sections.forEach((section) => {
      const permittedItems = section.items.filter((item) => {
        if (!item.requiredCapability) return true;
        return userCapabilities.includes(item.requiredCapability);
      });

      if (permittedItems.length > 0) {
        newSections.push({ ...section, items: permittedItems });
      }
    });

    permittedDropdowns[key] = {
      ...dropdown,
      sections: newSections,
    };
  });

  return permittedDropdowns;
};
