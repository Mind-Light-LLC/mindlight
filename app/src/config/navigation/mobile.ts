import { getPermittedNavigation } from './dropdowns';

const flattenSections = (sections) =>
  sections.flatMap((section) => section.items.map((item) => ({ ...item })));

const pickItemsById = (sections, ids) => {
  const items = new Map(flattenSections(sections).map((item) => [item.id, item]));
  return ids.map((id) => items.get(id)).filter(Boolean);
};

export const getPermittedMobileNavigation = (userCapabilities = [], isAdmin = false) => {
  const permNav = getPermittedNavigation(userCapabilities, isAdmin);
  return [
    {
      id: 'platform',
      label: 'Platform',
      expandable: true,
      items: pickItemsById(permNav.platform.sections, [
        'impact-crm',
        'payment-handling',
        'ai-governance',
      ]),
    },
    {
      id: 'solutions',
      label: 'Solutions',
      expandable: true,
      items: pickItemsById(permNav.solutions.sections, [
        'donor-intelligence',
        'agent-workforce',
        'grant-orchestrator',
      ]),
    },
    { id: 'trust', label: 'Trust', to: '/trust' },
    {
      id: 'resources',
      label: 'Resources',
      expandable: true,
      items: pickItemsById(permNav.resources.sections, [
        'platform-guide',
        'our-data',
        'why-trust-us',
        'contact',
      ]),
    },
    { id: 'pricing', label: 'Pricing', to: '/pricing' },
  ]
    .map((section) => {
      // Keep empty expandable sections? Or remove them if their items emptied out?
      // We'll keep them consistent so it hides them if no items exist.
      if (section.expandable && (!section.items || section.items.length === 0)) {
        return null;
      }
      return section;
    })
    .filter(Boolean);
};
