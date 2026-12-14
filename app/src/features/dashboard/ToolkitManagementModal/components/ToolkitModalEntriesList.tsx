import React from 'react';
import { FaTrash } from 'react-icons/fa';

import type { ToolkitRecordItem, ToolkitType } from '../types';

export interface ToolkitModalEntriesListProps {
  type: ToolkitType;
  data: ToolkitRecordItem[];
  onEdit: (item: ToolkitRecordItem) => void;
  onDelete: (id: string) => void;
}

function entryTitle(type: ToolkitType, item: ToolkitRecordItem): string {
  if (type === 'strategy') return String(item.goal_title ?? '');
  if (type === 'social') return String(item.platform?.toUpperCase() ?? '');
  if (type === 'media') return String(item.title ?? '');
  if (type === 'board') return String(item.member_name ?? '');
  if (type === 'grants') return String(item.funder_name ?? '');
  if (type === 'outputs') return String(item.metric_name ?? '');
  return String(item.profiles?.full_name?.toUpperCase() ?? 'VOLUNTEER');
}

const ToolkitModalEntriesList = ({
  type,
  data,
  onEdit,
  onDelete,
}: ToolkitModalEntriesListProps) => (
  <div style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
    <h3
      style={{
        fontSize: '0.7rem',
        color: '#888',
        marginBottom: '1.5rem',
        opacity: 0.8,
        letterSpacing: '2px',
      }}
    >
      // PREVIOUS ENTRIES
    </h3>
    <div
      style={{
        flex: 1,
        minHeight: '300px',
        background: 'rgba(255,255,255,0.02)',
        borderRadius: '24px',
        border: '1px solid rgba(255,255,255,0.05)',
        overflowY: 'auto',
        padding: '1rem',
      }}
    >
      {data.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '4rem',
            opacity: 0.3,
            fontSize: '0.7rem',
            letterSpacing: '1px',
          }}
        >
          // NO DATA FOUND
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {data.map((item) => (
            <div
              key={item.id}
              style={{
                background: 'rgba(0,0,0,0.3)',
                padding: '1.2rem',
                borderRadius: '16px',
                border: '1px solid rgba(255,255,255,0.03)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    fontWeight: 'bold',
                    fontSize: '0.75rem',
                    color: '#D4AF37',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {entryTitle(type, item)}
                </div>
                <div
                  style={{
                    fontSize: '0.6rem',
                    color: '#666',
                    marginTop: '0.4rem',
                    letterSpacing: '1px',
                  }}
                >
                  {type === 'grants'
                    ? `$${typeof item.amount_requested === 'number' ? item.amount_requested.toLocaleString() : ''}`
                    : item.created_at
                      ? new Date(item.created_at).toLocaleDateString()
                      : 'RECORDED'}
                  {item.status && (
                    <span style={{ marginLeft: '1rem', color: '#888' }}>
                      [ {String(item.status).toUpperCase()} ]
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#D4AF37',
                    cursor: 'pointer',
                    opacity: 0.5,
                    padding: '0.5rem',
                  }}
                >
                  EDIT
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#e74c3c',
                    cursor: 'pointer',
                    opacity: 0.5,
                    padding: '0.5rem',
                  }}
                >
                  <FaTrash size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);

export default ToolkitModalEntriesList;
