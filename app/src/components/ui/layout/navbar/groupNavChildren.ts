import type { NavDropdownChild } from '@/config/navigation';

export interface NavChildSection {
  /** Caption shared by the section's items; undefined for ungrouped items. */
  group?: string;
  items: NavDropdownChild[];
}

/**
 * Splits dropdown children into runs of consecutive items that share a
 * `group`, preserving config order. Both the desktop popover and the mobile
 * drawer read this, so the two show the same sections in the same order.
 */
export const groupNavChildren = (items: NavDropdownChild[]): NavChildSection[] => {
  const sections: NavChildSection[] = [];
  for (const item of items) {
    const last = sections[sections.length - 1];
    if (last && last.group === item.group) {
      last.items.push(item);
    } else {
      sections.push({ group: item.group, items: [item] });
    }
  }
  return sections;
};
