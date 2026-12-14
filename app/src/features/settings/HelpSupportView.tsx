import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { SettingsBackButton } from './components/settingsUi';
import { SettingsPanelHeader, SETTINGS_THEME as T } from './shell';
import { FAQ_ITEMS } from './help-support-view/constants';
import FAQItem from './help-support-view/FAQItem';
import ContactCards from './help-support-view/ContactCards';
import ResourcesPanel from './help-support-view/ResourcesPanel';

export type HelpSupportViewProps = {
  onBack?: () => void;
};

void SettingsBackButton;

const HelpSupportView: React.FC<HelpSupportViewProps> = () => {
  const [openFAQ, setOpenFAQ] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredFAQ = searchQuery
    ? FAQ_ITEMS.filter(
        (item) =>
          item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.a.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : FAQ_ITEMS;

  return (
    <div style={{ maxWidth: '100%', fontFamily: T.font, paddingBottom: '3rem' }}>
      <SettingsPanelHeader title="Help" note="Direct support, live service status, and answers." />

      <ContactCards />

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
          gap: '1.5rem',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '1rem',
            }}
          >
            <h3
              style={{
                fontSize: '0.75rem',
                fontWeight: '700',
                color: T.muted,
                textTransform: 'uppercase',
                letterSpacing: '1px',
                margin: 0,
              }}
            >
              Frequently Asked Questions
            </h3>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: T.card,
              border: `1px solid ${T.borderSubtle}`,
              borderRadius: '12px',
              padding: '0.6rem 1rem',
              marginBottom: '1rem',
            }}
          >
            <Search size={16} color={T.muted} />
            <input
              type="text"
              aria-label="Search questions"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions..."
              style={{
                flex: 1,
                background: 'none',
                border: 'none',
                outline: 'none',
                fontSize: '0.85rem',
                color: T.ink,
                fontFamily: T.font,
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {filteredFAQ.map((item, idx) => (
              <FAQItem
                key={idx}
                item={item}
                isOpen={openFAQ === idx}
                onToggle={() => setOpenFAQ(openFAQ === idx ? null : idx)}
              />
            ))}
            {filteredFAQ.length === 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '2rem',
                  color: T.muted,
                  fontSize: '0.85rem',
                }}
              >
                No results found. Try a different search or email contact@mindlight.studio.
              </div>
            )}
          </div>
        </div>

        <ResourcesPanel />
      </div>
    </div>
  );
};

export default HelpSupportView;
