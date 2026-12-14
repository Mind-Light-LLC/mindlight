/**
 * CaseBuilder - Campaign Document Editor orchestrator.
 *
 * Select a campaign, then open a full-screen rich-text document editor
 * to create overview documents, newsletters, and cases for support.
 * All progress is auto-saved to Supabase.
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CustomSelect from '@components/ui/CustomSelect';
import { FileEdit, Rocket, PenTool, ChevronRight } from 'lucide-react';
import CampaignDocumentEditor from './document-editor/CampaignDocumentEditor';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

const CaseBuilder = ({
  campaign: _campaign,
  campaigns = [],
  nonprofit,
}: {
  campaign?: { id?: string | number; name?: string; goal?: number };
  campaigns?: Array<{
    id: string | number;
    name?: string;
    goal?: number | null;
    description?: string | null;
    document_content?: { word_count?: number; html?: string; updated_at?: string } | null;
  }>;
  nonprofit?: Record<string, unknown> | null;
}) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState(
    String(_campaign?.id || campaigns[0]?.id || ''),
  );
  const [editorOpen, setEditorOpen] = useState(false);

  const selectedCampaign =
    campaigns.find((c) => String(c.id) === String(selectedCampaignId)) || null;

  const handleOpenEditor = (campaignOverride?: { id: string | number }) => {
    const target = campaignOverride || selectedCampaign;
    if (!target) return;
    setSelectedCampaignId(String(target.id));
    setEditorOpen(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Bar - Campaign Selector */}
      <div
        style={{
          ...neutralGlass(),
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: '16px',
          padding: '1rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <FileEdit size={22} color="#2563EB" style={{ flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: '200px' }}>
          {campaigns.length > 0 ? (
            <CustomSelect
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              options={[
                { label: '- Select a campaign -', value: '' },
                ...campaigns.map((c) => ({
                  label: `${c.name}${c.goal ? ` ($${Number(c.goal).toLocaleString()})` : ''}`,
                  value: String(c.id),
                })),
              ]}
              style={{ width: '100%' }}
            />
          ) : (
            <span style={{ fontSize: '0.85rem', color: '#888' }}>
              No campaigns yet - create one to get started
            </span>
          )}
        </div>

        {selectedCampaignId && (
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => handleOpenEditor()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1.15rem',
              ...accentGlass('#2563EB'),
              border: 'none',
              borderRadius: '10px',
              fontSize: '0.82rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #000)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <PenTool size={15} /> Open Editor
          </motion.button>
        )}
      </div>

      {/* Empty state - no campaign selected */}
      {!selectedCampaignId && (
        <div
          style={{
            ...neutralGlass(),
            border: '1.5px dashed rgba(0,0,0,0.1)',
            borderRadius: '20px',
            padding: '3rem 2rem',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '16px',
              background: 'rgba(37, 99, 235, 0.1)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1rem',
            }}
          >
            <FileEdit size={28} color="#2563EB" />
          </div>
          <h3
            style={{
              margin: '0 0 0.5rem 0',
              fontSize: '1.1rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            Select a Campaign
          </h3>
          <p
            style={{
              margin: 0,
              fontSize: '0.85rem',
              color: '#888',
              maxWidth: '450px',
              marginInline: 'auto',
              lineHeight: '1.6',
            }}
          >
            Choose a campaign from the dropdown above to create or edit your campaign document - an
            overview, newsletter, or case for support.
          </p>
        </div>
      )}

      {selectedCampaign && (
        <CaseRecordCard campaign={selectedCampaign} onOpen={() => handleOpenEditor()} />
      )}

      {/* Campaign selected - document cards */}
      {selectedCampaignId && selectedCampaign && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Quick links / all campaigns */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '0.75rem',
            }}
          >
            {campaigns
              .filter((c) => c.id !== selectedCampaignId)
              .slice(0, 4)
              .map((c) => (
                <motion.div
                  key={c.id}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setSelectedCampaignId(String(c.id));
                  }}
                  style={{
                    ...neutralGlass(),
                    border: '1px solid rgba(0,0,0,0.06)',
                    borderRadius: '14px',
                    padding: '1rem 1.25rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'rgba(37, 99, 235,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Rocket size={16} color="#2563EB" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.85rem',
                        fontWeight: '700',
                        color: 'var(--ml-color-text-primary, #1a1a1a)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {c.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#999' }}>
                      {(c.document_content?.word_count ?? 0) > 0
                        ? `${c.document_content?.word_count} words`
                        : 'No document yet'}
                    </div>
                  </div>
                  <ChevronRight size={14} color="#ccc" />
                </motion.div>
              ))}
          </div>
        </div>
      )}

      {/* Full-screen Document Editor */}
      <AnimatePresence>
        {editorOpen && selectedCampaign && (
          <CampaignDocumentEditor
            campaign={{ ...selectedCampaign, id: String(selectedCampaign.id) }}
            nonprofit={nonprofit}
            onClose={() => setEditorOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

function recordedAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function CaseRecordCard({
  campaign,
  onOpen,
}: {
  campaign: {
    name?: string;
    goal?: number | null;
    description?: string | null;
    document_content?: { word_count?: number; html?: string; updated_at?: string } | null;
  };
  onOpen: () => void;
}) {
  const words = recordedAmount(campaign.document_content?.word_count);
  const html = campaign.document_content?.html;
  const hasCase = (words !== null && words > 0) || (typeof html === 'string' && html.trim() !== '');
  const goal = recordedAmount(campaign.goal);
  const updatedRaw = campaign.document_content?.updated_at;
  const updatedDate = typeof updatedRaw === 'string' ? new Date(updatedRaw) : null;
  const updatedLabel =
    updatedDate && !Number.isNaN(updatedDate.getTime())
      ? updatedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : null;
  const description = campaign.description?.trim() ?? '';

  return (
    <div
      style={{
        background: 'var(--ml-color-surface-card)',
        border: '1px solid var(--ml-color-border-subtle)',
        borderRadius: 12,
        padding: 24,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div
        style={{
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: 10,
          letterSpacing: '0.08em',
          color: 'var(--ml-color-text-muted)',
        }}
      >
        CASE FOR SUPPORT
      </div>
      <h2
        style={{
          fontFamily: '"Fraunces", Georgia, serif',
          fontSize: 20,
          fontWeight: 500,
          margin: 0,
          color: 'var(--ml-color-text-primary)',
        }}
      >
        {campaign.name?.trim() || 'Untitled campaign'}
      </h2>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ml-color-text-muted)', lineHeight: 1.5 }}>
        {hasCase
          ? `A case is saved${words !== null && words > 0 ? ` (${words} words)` : ''}${updatedLabel ? `, last saved ${updatedLabel}` : ''}. Change it in the editor. The editor is what saves it.`
          : 'No case for support is saved yet. Open the editor to write one. There is no draft to accept until that save exists.'}
      </p>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ml-color-text-primary)' }}>
        Goal on the campaign record:{' '}
        {goal === null ? 'not set' : `$${goal.toLocaleString('en-US')}`}
      </p>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ml-color-text-muted)', lineHeight: 1.5 }}>
        {description || 'No description is saved on this campaign.'}
      </p>
      <button
        type="button"
        onClick={onOpen}
        style={{
          alignSelf: 'flex-start',
          marginTop: 4,
          padding: '0.55rem 1.15rem',
          ...accentGlass('#2563EB'),
          border: 'none',
          borderRadius: 10,
          fontSize: '0.82rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-primary, #000)',
          cursor: 'pointer',
        }}
      >
        {hasCase ? 'Open editor' : 'Write the case'}
      </button>
    </div>
  );
}

export default CaseBuilder;
