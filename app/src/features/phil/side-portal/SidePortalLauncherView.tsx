import React, { useMemo, useState } from 'react';
import {
  FileText,
  ClipboardList,
  HeartHandshake,
  FileSpreadsheet,
  FolderOpen,
  Search,
  TrendingUp,
  Layers,
  Mail,
  Send,
  UserCheck,
} from 'lucide-react';
import {
  OUTBOUND_DOC_CATEGORIES,
  filterOutboundDocs,
  type OutboundDocCategory,
  type OutboundDocKind,
} from './outboundDocTemplates';
import { normalizeSidePortalOmniInput } from './sidePortalModel';
import { sidePortalStyles } from './sidePortalStyles';
import type { SidePortalArtifactItem } from './sidePortalTypes';

export interface SidePortalLauncherViewProps {
  artifacts: readonly SidePortalArtifactItem[];
  onNavigateUrl: (url: string) => void;
  onOpenRunLog: () => void;
  onOpenFiles?: () => void;
  onCreateOutboundDoc?: (kind: OutboundDocKind) => void;
  onSelectArtifact: (item: SidePortalArtifactItem) => void;
}

function OutboundDocIcon({ kind, color }: { kind: OutboundDocKind; color: string }) {
  if (kind === 'donor_email') {
    return <Mail size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'mass_email') {
    return <Send size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'sign_in_sheet') {
    return <UserCheck size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'report' || kind === 'budget_vs_actual' || kind === 'tax_990') {
    return <FileSpreadsheet size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'meeting_minutes') {
    return <ClipboardList size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'giving_details' || kind === 'donor_retention') {
    return <HeartHandshake size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'campaign_roi' || kind === 'campaign_pledges') {
    return <TrendingUp size={15} color={color} aria-hidden="true" />;
  }
  if (kind === 'program_sheet') {
    return <Layers size={15} color={color} aria-hidden="true" />;
  }
  return <FileText size={15} color={color} aria-hidden="true" />;
}

function ArtifactRowButton({
  item,
  onSelect,
}: {
  item: SidePortalArtifactItem;
  onSelect: (item: SidePortalArtifactItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      style={{
        ...sidePortalStyles.sectionCard,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        padding: '9px 12px',
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontSize: '12.5px',
            fontWeight: 700,
            color: 'var(--ml-color-text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {item.title}
        </span>
        <span
          style={{
            display: 'block',
            fontSize: '11px',
            color: 'var(--ml-color-text-muted)',
            marginTop: '2px',
          }}
        >
          {item.subtitle}
        </span>
      </span>
      <span
        style={{
          fontSize: '10.5px',
          fontWeight: 700,
          padding: '2px 8px',
          borderRadius: '999px',
          background: `color-mix(in srgb, ${item.accentHex} 14%, transparent)`,
          color: item.accentHex,
          flexShrink: 0,
        }}
      >
        {item.domainLabel}
      </span>
    </button>
  );
}

export function SidePortalLauncherView({
  artifacts,
  onNavigateUrl,
  onOpenFiles,
  onCreateOutboundDoc,
  onSelectArtifact,
}: SidePortalLauncherViewProps) {
  const [omniValue, setOmniValue] = useState('');
  const [category, setCategory] = useState<OutboundDocCategory>('all');

  const parsedOmni = useMemo(() => normalizeSidePortalOmniInput(omniValue), [omniValue]);

  const visibleDocs = useMemo(
    () => filterOutboundDocs(category, parsedOmni.kind === 'url' ? '' : parsedOmni.query),
    [category, parsedOmni],
  );

  const filteredArtifacts = useMemo(() => {
    if (parsedOmni.kind === 'url' || !parsedOmni.query) return artifacts;
    const q = parsedOmni.query.toLowerCase();
    return artifacts.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.domainLabel.toLowerCase().includes(q) ||
        a.conversationTitle.toLowerCase().includes(q),
    );
  }, [artifacts, parsedOmni]);

  const activeArtifacts = useMemo(
    () => filteredArtifacts.filter((item) => Boolean(item.liveDraftId)),
    [filteredArtifacts],
  );
  const previousArtifacts = useMemo(
    () => filteredArtifacts.filter((item) => !item.liveDraftId),
    [filteredArtifacts],
  );

  const handleOmniSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolved = normalizeSidePortalOmniInput(omniValue);
    if (resolved.kind === 'url') {
      onNavigateUrl(resolved.url);
      return;
    }
    if (filteredArtifacts[0]) {
      onSelectArtifact(filteredArtifacts[0]);
    }
  };

  return (
    <div
      data-testid="side-portal-launcher-view"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}
    >
      <form onSubmit={handleOmniSubmit} style={sidePortalStyles.omniForm}>
        <Search
          size={15}
          aria-hidden="true"
          style={{ color: 'var(--ml-color-text-muted)', flexShrink: 0 }}
        />
        <input
          type="text"
          style={sidePortalStyles.omniInput}
          aria-label="Search artifacts, documents, or enter a URL"
          placeholder="Search documents, files, or enter a URL..."
          value={omniValue}
          onChange={(e) => setOmniValue(e.target.value)}
        />
        {parsedOmni.kind === 'url' ? (
          <button
            type="submit"
            style={{
              padding: '3px 9px',
              borderRadius: '999px',
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'var(--ml-color-bg-elevated)',
              color: 'var(--ml-color-text-primary)',
              fontSize: '11px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Open URL
          </button>
        ) : null}
      </form>

      {/* Active work & open drafts right at the top when present */}
      {activeArtifacts.length > 0 ? (
        <div
          data-testid="side-portal-active-work"
          style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
        >
          <span style={sectionHeaderStyle}>Active Work ({activeArtifacts.length})</span>
          {activeArtifacts.map((item) => (
            <ArtifactRowButton key={item.id} item={item} onSelect={onSelectArtifact} />
          ))}
        </div>
      ) : null}

      {/* Category filter pills: All | Outreach | Finance | Campaigns | Operations */}
      <div
        role="group"
        aria-label="Filter documents by category"
        style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
      >
        {OUTBOUND_DOC_CATEGORIES.map((cat) => {
          const active = cat.key === category;
          return (
            <button
              key={cat.key}
              type="button"
              data-testid={`side-portal-cat-${cat.key}`}
              aria-pressed={active}
              onClick={() => setCategory(cat.key)}
              style={{
                padding: '4px 11px',
                borderRadius: '999px',
                border: active
                  ? '1px solid var(--ml-color-text-primary)'
                  : '1px solid var(--ml-color-border-subtle)',
                background: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-bg-elevated)',
                color: active ? 'var(--ml-color-bg-elevated)' : 'var(--ml-color-text-muted)',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Editable outbound documents (generate on the fly & export) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <span style={sectionHeaderStyle}>Editable Documents (Generate &amp; Export)</span>
        <div
          style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}
        >
          {visibleDocs.map((doc) => (
            <button
              key={doc.kind}
              type="button"
              data-testid={`side-portal-doc-${doc.kind}`}
              onClick={() => onCreateOutboundDoc?.(doc.kind)}
              style={docTileStyle}
            >
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  gap: '6px',
                }}
              >
                <span
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    background: `color-mix(in srgb, ${doc.accentHex} 12%, transparent)`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <OutboundDocIcon kind={doc.kind} color={doc.accentHex} />
                </span>
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-muted)',
                    background: 'var(--ml-color-bg-elevated)',
                    border: '1px solid var(--ml-color-border-subtle)',
                    borderRadius: '6px',
                    padding: '2px 6px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {doc.formats}
                </span>
              </span>
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {doc.title}
              </span>
              <span
                style={{ fontSize: '11px', lineHeight: 1.35, color: 'var(--ml-color-text-muted)' }}
              >
                {doc.subtitle}
              </span>
            </button>
          ))}
        </div>

        {onOpenFiles ? (
          <button
            type="button"
            data-testid="side-portal-open-files"
            onClick={onOpenFiles}
            style={doorRowStyle}
          >
            <span style={doorLabelStyle}>
              <FolderOpen size={15} aria-hidden="true" />
              <span>Open Workspace File</span>
            </span>
            <span
              style={{ fontSize: '11px', color: 'var(--ml-color-text-muted)', fontWeight: 600 }}
            >
              Library
            </span>
          </button>
        ) : null}
      </div>

      {/* Previous work & past artifacts below */}
      <div
        data-testid="side-portal-previous-work"
        style={{ borderTop: '1px solid var(--ml-color-border-subtle)', paddingTop: '12px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={sectionHeaderStyle}>Previous Work ({previousArtifacts.length})</span>
        </div>

        {previousArtifacts.length === 0 ? (
          <div
            style={{
              ...sidePortalStyles.wellBox,
              marginTop: '8px',
              fontSize: '12px',
              color: 'var(--ml-color-text-muted)',
            }}
          >
            Confirmed empty: donor threads, mass emails, newsletters, reports, sign-in sheets, and
            saved drafts appear here across every screen.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
            {previousArtifacts.map((item) => (
              <ArtifactRowButton key={item.id} item={item} onSelect={onSelectArtifact} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const sectionHeaderStyle: React.CSSProperties = {
  fontSize: '10.5px',
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: 'var(--ml-color-text-muted)',
};

const docTileStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '4px',
  padding: '10px 11px',
  borderRadius: '12px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  textAlign: 'left',
  cursor: 'pointer',
};

const doorRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
  padding: '9px 11px',
  borderRadius: '10px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  textAlign: 'left',
};

const doorLabelStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '8px',
};
