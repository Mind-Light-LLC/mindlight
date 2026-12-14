import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Rocket, FileText, Edit2, MoreVertical, Lock } from 'lucide-react';
import { StatusBadge, ProgressBar } from './CampaignUI';
import type { CampaignCardProps } from './CampaignCard.types';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import { CampaignCardMenu } from './CampaignCardMenu';

export const CampaignCard = ({
  campaign,
  onEdit,
  onViewGrants,
  onDelete,
  onArchive,
  onOpenDocument,
  userPermissions = {},
}: CampaignCardProps) => {
  const [menuOpen, setMenuOpen] = useState(false);

  // Check permissions
  const canEdit = userPermissions.canEditCampaigns === true;
  const canDelete = userPermissions.canDeleteCampaigns === true;
  const canArchive = userPermissions.canArchiveCampaigns === true;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      style={{
        ...neutralGlass(),
        border: '1px solid rgba(0,0,0,0.08)',
        borderRadius: '20px',
        padding: '1.5rem',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        position: 'relative',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '1rem',
        }}
      >
        <div style={{ flex: 1 }}>
          <h3
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              marginBottom: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                background:
                  'linear-gradient(135deg, rgba(37, 99, 235, 0.2) 0%, rgba(37, 99, 235, 0.1) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Rocket size={16} color="#2563EB" />
            </div>
            {campaign.name}
          </h3>
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--ml-color-text-muted, #666)',
              lineHeight: '1.5',
              marginTop: '0.5rem',
            }}
          >
            {campaign.description || 'No description provided'}
          </p>
        </div>

        {/* Status Badge and Menu */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
          <StatusBadge status={campaign.status} />

          {/* Three Dot Menu */}
          <div style={{ position: 'relative' }}>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid rgba(0,0,0,0.08)',
                ...(menuOpen ? accentGlass('#2563EB') : neutralGlass()),
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s',
              }}
            >
              <MoreVertical size={16} color="#666" />
            </motion.button>

            {menuOpen && (
              <div
                role="presentation"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuOpen(false);
                }}
                style={{ position: 'fixed', inset: 0, zIndex: 99 }}
              />
            )}
            <CampaignCardMenu
              open={menuOpen}
              campaign={campaign}
              canArchive={canArchive}
              canDelete={canDelete}
              onArchive={onArchive}
              onDelete={onDelete}
              onClose={() => setMenuOpen(false)}
            />
          </div>
        </div>
      </div>

      {/* Progress */}
      <div style={{ marginBottom: '1.25rem' }}>
        <ProgressBar current={campaign.raised || 0} goal={campaign.goal || 10000} />
      </div>

      {/* Stats Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '1rem',
          padding: '1rem',
          background: 'rgba(0,0,0,0.02)',
          borderRadius: '12px',
          marginBottom: '1rem',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '0.7rem',
              color: '#888',
              marginBottom: '0.25rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Donors
          </div>
          <div
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {campaign.donorCount || 0}
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '0.7rem',
              color: '#888',
              marginBottom: '0.25rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Grants
          </div>
          <div
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {campaign.grantCount || 0}
          </div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '0.7rem',
              color: '#888',
              marginBottom: '0.25rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Days Left
          </div>
          <div
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              color: campaign.daysLeft <= 7 ? '#ef4444' : '#1a1a1a',
            }}
          >
            {campaign.daysLeft || '∞'}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenDocument?.(campaign);
          }}
          style={{
            flex: 1,
            padding: '0.65rem',
            background: 'rgba(37, 99, 235,0.08)',
            border: '1px solid rgba(37, 99, 235,0.2)',
            borderRadius: '10px',
            color: '#2563EB',
            fontWeight: '700',
            fontSize: '0.78rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
          }}
        >
          <FileText size={15} />
          Document
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onViewGrants(campaign);
          }}
          style={{
            flex: 1,
            padding: '0.65rem',
            ...accentGlass('#2563EB'),
            border: 'none',
            borderRadius: '10px',
            color: 'var(--ml-color-text-primary, #000)',
            fontWeight: '700',
            fontSize: '0.78rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
          }}
        >
          <Rocket size={15} />
          Grant
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (!canEdit) return;
            onEdit(campaign);
          }}
          disabled={!canEdit}
          style={{
            padding: '0.65rem',
            background: canEdit ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0.03)',
            border: 'none',
            borderRadius: '10px',
            color: canEdit
              ? 'var(--ml-color-text-muted, #666)'
              : 'var(--ml-color-text-muted, #bbb)',
            cursor: canEdit ? 'pointer' : 'not-allowed',
            opacity: canEdit ? 1 : 0.7,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.3rem',
          }}
        >
          <Edit2 size={16} />
          {!canEdit && <Lock size={12} />}
        </button>
      </div>
    </motion.div>
  );
};
