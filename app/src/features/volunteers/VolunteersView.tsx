import React, { useState, type CSSProperties } from 'react';
import {
  UserPlus,
  LayoutDashboard,
  Users,
  Calendar,
  Megaphone,
  Settings as SettingsIcon,
  Calculator,
  Sparkles,
} from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { WorkspaceTabTransition } from '@components/ui/workspace';

import OverviewSubtab from './OverviewSubtab';
import PeopleSubtab from './PeopleSubtab';
import ValueCalculatorSubtab from './ValueCalculatorSubtab';
import OpportunitiesSubtab from './OpportunitiesSubtab';
import EventsSubtab from './EventsSubtab';
import PromoteSubtab from './PromoteSubtab';
import SettingsSubtab from './SettingsSubtab';
import GroupedTabNav from '@components/ui/GroupedTabNav';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';

const FONT = "'Manrope', sans-serif";
const VOLUNTEER_ROOT_STYLE: CSSProperties & { '--ml-accent-volunteers': string } = {
  '--ml-accent-volunteers': '#7c3aed',
  display: 'flex',
  flexDirection: 'column',
  gap: '2rem',
  fontFamily: FONT,
};

const VOLUNTEER_TAB_GROUPS = [
  {
    id: 'operations',
    label: 'Operations',
    icon: LayoutDashboard,
    color: 'var(--ml-accent-volunteers, #7c3aed)',
    children: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'people', label: 'People', icon: Users },
      { id: 'value', label: 'Value Calculator', icon: Calculator },
    ],
  },
  {
    id: 'coordination',
    label: 'Coordination',
    icon: Calendar,
    color: '#3b82f6',
    children: [
      { id: 'opportunities', label: 'Opportunities', icon: Sparkles },
      { id: 'events', label: 'Events', icon: Calendar },
    ],
  },
  {
    id: 'growth',
    label: 'Growth & Config',
    icon: Megaphone,
    color: '#22c55e',
    children: [
      { id: 'promote', label: 'Promote', icon: Megaphone },
      { id: 'settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

/**
 * Reads its data from the workspace context rather than props (Phase 1 of the
 * descriptor program). Zero props: the whole body is now driven by what the
 * workspace already knows, which is what lets a registry mount it by name.
 */
const VolunteersView = () => {
  const { nonprofit, volunteers } = useWorkspaceData();
  const [activeSubtab, setActiveSubtab] = useState('overview');

  return (
    <div style={VOLUNTEER_ROOT_STYLE}>
      {/* Standardized Header */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.5rem',
          }}
        >
          <h2
            style={{
              fontSize: '1.8rem',
              fontWeight: '900',
              color: 'var(--text-primary, #1a1a1a)',
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontFamily: FONT,
              letterSpacing: '-0.02em',
            }}
          >
            <UserPlus size={28} color="var(--ml-accent-volunteers, #7c3aed)" />
            Volunteers
          </h2>
        </div>

        {/* Grouped Tab Navigation */}
        <GroupedTabNav
          groups={VOLUNTEER_TAB_GROUPS}
          activeTab={activeSubtab}
          onTabChange={setActiveSubtab}
        />
      </div>

      {/* Content Area */}
      <WorkspaceTabTransition tabKey={activeSubtab}>
        {activeSubtab === 'overview' && (
          <OverviewSubtab nonprofit={nonprofit} volunteers={volunteers} />
        )}
        {activeSubtab === 'people' && <PeopleSubtab nonprofitId={nonprofit?.id} />}
        {activeSubtab === 'value' && <ValueCalculatorSubtab nonprofit={nonprofit} />}
        {activeSubtab === 'opportunities' && <OpportunitiesSubtab nonprofit={nonprofit} />}
        {activeSubtab === 'events' && <EventsSubtab nonprofit={nonprofit} />}
        {activeSubtab === 'promote' && <PromoteSubtab nonprofit={nonprofit} />}
        {activeSubtab === 'settings' && <SettingsSubtab nonprofit={nonprofit} />}
      </WorkspaceTabTransition>
    </div>
  );
};

export default VolunteersView;
