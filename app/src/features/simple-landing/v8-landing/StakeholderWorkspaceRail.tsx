import React from 'react';
import { FolderOpen, Plus } from 'lucide-react';
import type { StakeholderRailItem } from './stakeholderWorkspacesData';

export interface StakeholderWorkspaceRailProps {
  orgName: string;
  orgLocation: string;
  items: ReadonlyArray<StakeholderRailItem>;
  moreItems: ReadonlyArray<StakeholderRailItem>;
  activeIdx: number;
  onSelectIdx: (idx: number) => void;
  onSelectMore?: (idx: number) => void;
  onNewWorkspace: () => void;
  onOpenMemory: () => void;
}

export function StakeholderWorkspaceRail({
  orgName,
  orgLocation,
  items,
  moreItems,
  activeIdx,
  onSelectIdx,
  onSelectMore,
  onNewWorkspace,
  onOpenMemory,
}: StakeholderWorkspaceRailProps): JSX.Element {
  return (
    <aside
      aria-label="Stakeholder workspace navigation"
      data-testid="stakeholder-workspace-rail"
      style={{
        width: 200,
        flexShrink: 0,
        height: '100%',
        background: '#ebedf0',
        borderRight: '1px solid rgba(24, 24, 27, 0.1)',
        padding: '12px 10px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        color: '#09090b',
        overflowY: 'auto',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '2px 6px 10px',
            borderBottom: '1px solid rgba(24, 24, 27, 0.1)',
          }}
        >
          <img
            src="/images/mind-light-mark-black.png"
            alt=""
            style={{ width: 22, height: 22, objectFit: 'contain', flexShrink: 0 }}
          />
          <div style={{ minWidth: 0, lineHeight: 1.2 }}>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: '#09090b',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {orgName}
            </div>
            <div
              style={{
                fontSize: 10.5,
                color: '#71717a',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {orgLocation}
            </div>
          </div>
        </div>

        <nav
          aria-label="Workspace rooms"
          style={{ display: 'flex', flexDirection: 'column', gap: 3 }}
        >
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                data-walkthrough-anchor={item.id}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectIdx(idx)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '7px 10px',
                  borderRadius: 10,
                  border: active ? `1px solid ${item.accent}44` : '1px solid transparent',
                  background: active ? `${item.accent}18` : 'transparent',
                  color: active ? '#09090b' : '#3f3f46',
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span style={{ color: item.accent, display: 'inline-flex', flexShrink: 0 }}>
                    <Icon size={15} aria-hidden={true} />
                  </span>
                  <span
                    style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  >
                    {item.label}
                  </span>
                </span>
                {item.badge ? (
                  <span
                    style={{
                      minWidth: 18,
                      height: 18,
                      padding: '0 5px',
                      borderRadius: 999,
                      background: item.accent,
                      color: '#ffffff',
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onNewWorkspace}
            style={{
              marginTop: 4,
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '7px 10px',
              borderRadius: 10,
              border: '1px dashed rgba(24, 24, 27, 0.16)',
              background: 'transparent',
              color: '#52525b',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <Plus size={14} aria-hidden={true} />
            <span>New workspace</span>
          </button>

          {moreItems.length > 0 ? (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div
                style={{ fontSize: 10.5, fontWeight: 700, color: '#71717a', padding: '2px 10px' }}
              >
                ··· More
              </div>
              {moreItems.map((item, moreIdx) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => (onSelectMore ? onSelectMore(moreIdx) : onOpenMemory())}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '6px 10px',
                      borderRadius: 9,
                      border: 0,
                      background: 'transparent',
                      color: '#52525b',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ color: item.accent, display: 'inline-flex', flexShrink: 0 }}>
                      <Icon size={14} aria-hidden={true} />
                    </span>
                    <span
                      style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </nav>
      </div>

      <div
        style={{
          borderTop: '1px solid rgba(24, 24, 27, 0.08)',
          paddingTop: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
      >
        <button
          type="button"
          onClick={onOpenMemory}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 10px',
            borderRadius: 10,
            border: 0,
            background: 'transparent',
            color: '#52525b',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <FolderOpen size={14} aria-hidden={true} />
          <span>Memory and files</span>
        </button>
      </div>
    </aside>
  );
}
