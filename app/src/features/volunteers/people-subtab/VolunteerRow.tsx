import React from 'react';
import { Mail, Phone, MapPin, MoreHorizontal } from 'lucide-react';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import StatusBadge from './StatusBadge';
import directory from './directoryTable.module.css';

// ── Volunteer Card Row ──────────────────────────────────────────────────────
const VolunteerRow = ({ volunteer }) => {
  const fullName =
    volunteer.full_name?.trim() ||
    [volunteer.first_name, volunteer.last_name].filter(Boolean).join(' ') ||
    volunteer.email ||
    'Unknown';
  const location = [volunteer.city, volunteer.state].filter(Boolean).join(', ');
  const phoneStatus = volunteer.phone
    ? `${volunteer.phone} · verification not recorded`
    : 'No phone on file';

  return (
    <div className={`${directory.grid} ${directory.row}`}>
      <div
        className={directory.clip}
        style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: DASHBOARD_TAB_ACCENTS.volunteers,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ml-color-accent-gold-ink, #fdfaf2)',
            fontSize: '0.8rem',
            fontWeight: '700',
            flexShrink: 0,
          }}
        >
          {(volunteer.first_name?.[0] || '?').toUpperCase()}
        </div>
        <div>
          <div
            style={{
              fontWeight: '600',
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {fullName}
          </div>
          {volunteer.email && (
            <div
              style={{
                fontSize: '0.75rem',
                color: '#888',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <Mail size={10} /> {volunteer.email}
            </div>
          )}
          {volunteer.hasWorkspaceAccess && (
            <div
              style={{ fontSize: '0.7rem', color: 'var(--ml-color-text-muted)', fontWeight: 600 }}
            >
              Workspace access
            </div>
          )}
        </div>
      </div>

      {/* Contact / iPhone verification status */}
      <div className={directory.clip}>
        <div
          style={{
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted, #555)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
          }}
        >
          <Phone size={12} /> {phoneStatus}
        </div>
        {location && (
          <div
            style={{
              fontSize: '0.75rem',
              color: '#888',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
              marginTop: '0.15rem',
            }}
          >
            <MapPin size={10} /> {location}
          </div>
        )}
      </div>

      {/* Role */}
      <div style={{ fontSize: '0.8rem', color: 'var(--ml-color-text-muted, #555)' }}>
        {volunteer.role || '—'}
      </div>

      {/* Hours */}
      <div
        style={{
          fontSize: '0.85rem',
          fontWeight: '600',
          color: 'var(--ml-color-text-primary, #333)',
        }}
      >
        {volunteer.total_hours ? `${volunteer.total_hours}h` : '0h'}
      </div>

      {/* Status */}
      <StatusBadge status={volunteer.status} />

      {/* Actions */}
      <button
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: '#888',
          padding: '0.25rem',
        }}
      >
        <MoreHorizontal size={16} />
      </button>
    </div>
  );
};

export default VolunteerRow;
