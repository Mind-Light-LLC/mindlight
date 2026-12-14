import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Check, Loader2 } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { AVAILABLE_CAPABILITIES } from '../constants';

interface RosterRowExpandedPanelProps {
  member: any;
  isExpanded: boolean;
  isPending: boolean;
  isProtected: boolean;
  getProtectedReason: () => string;
  localRole: string;
  setLocalRole: (value: string) => void;
  roleOptions: { value: string; label: string; desc?: string }[];
  localCapabilities: string[];
  setLocalCapabilities: (value: string[]) => void;
  handleToggleCap: (capId: string) => void;
  canEdit: boolean;
  canSaveRole: boolean;
  isSaving: boolean;
  handleSave: () => void;
  setIsExpanded: (value: boolean) => void;
}

export const RosterRowExpandedPanel = ({
  member,
  isExpanded,
  isPending,
  isProtected,
  getProtectedReason,
  localRole,
  setLocalRole,
  roleOptions,
  localCapabilities,
  setLocalCapabilities,
  handleToggleCap,
  canEdit,
  canSaveRole,
  isSaving,
  handleSave,
  setIsExpanded,
}: RosterRowExpandedPanelProps) => (
  /* Expanded Panel */
  <AnimatePresence>
    {isExpanded && !isPending && (
      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        style={{
          overflow: 'hidden',
          background: 'var(--ml-color-bg-surface, #fafafa)',
          borderTop: '1px solid rgba(0,0,0,0.03)',
        }}
      >
        {/* Protected Member Banner */}
        {isProtected && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '1rem 2rem',
              background: 'linear-gradient(135deg, rgba(231,76,60,0.04), rgba(231,76,60,0.02))',
              borderBottom: '1px solid rgba(231,76,60,0.08)',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(231,76,60,0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldAlert size={16} color="var(--ml-color-danger)" />
            </div>
            <div>
              <div
                style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--ml-color-danger)' }}
              >
                Protected Member — View Only
              </div>
              <div
                style={{
                  fontSize: '0.7rem',
                  color: 'var(--ml-color-text-muted, #999)',
                  marginTop: '0.1rem',
                }}
              >
                {getProtectedReason()}. Only a higher-tier administrator can modify this
                member&apos;s access.
              </div>
            </div>
          </div>
        )}

        <div
          style={{
            padding: '2rem',
            display: 'flex',
            gap: '3rem',
            opacity: isProtected ? 0.55 : 1,
            pointerEvents: isProtected ? 'none' : 'auto',
          }}
        >
          {/* Left Column: Role Control */}
          <div style={{ width: '250px', flexShrink: 0 }}>
            <h4
              style={{
                fontSize: '0.85rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                margin: '0 0 1rem 0',
              }}
            >
              Base Role
            </h4>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--ml-color-text-muted, #666)',
                marginBottom: '1rem',
                lineHeight: '1.5',
              }}
            >
              This determines the default permissions and access limits for the user across the app.
            </div>
            <CustomSelect
              value={localRole}
              onChange={(e) => setLocalRole(e.target.value)}
              disabled={isProtected}
              style={{
                width: '100%',
              }}
            >
              {roleOptions.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </CustomSelect>
          </div>

          {/* Right Column: Platform Module Capabilities (Explicit RBAC Override) */}
          <div style={{ flex: 1 }}>
            <h4
              style={{
                fontSize: '0.85rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                margin: '0 0 1rem 0',
              }}
            >
              Module Overrides
            </h4>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {AVAILABLE_CAPABILITIES.map((cap) => {
                const isActive = localCapabilities.includes(cap.id);
                return (
                  <div
                    key={cap.id}
                    role="button"
                    tabIndex={isProtected ? -1 : 0}
                    onClick={() => handleToggleCap(cap.id)}
                    onKeyDown={(e) => {
                      if (!isProtected && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleToggleCap(cap.id);
                      }
                    }}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: `1px solid ${isActive ? 'rgba(212, 175, 55, 0.4)' : 'rgba(0,0,0,0.08)'}`,
                      background: isActive
                        ? 'rgba(212, 175, 55, 0.04)'
                        : 'var(--ml-glass-surface-bg)',
                      cursor: isProtected ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      gap: '0.75rem',
                      alignItems: 'flex-start',
                      transition: 'all 0.2s',
                    }}
                  >
                    <div
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        background: isActive ? 'var(--ml-color-accent-gold)' : 'rgba(0,0,0,0.05)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isActive && <Check size={12} color="#fff" strokeWidth={3} />}
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: '700',
                          color: isActive
                            ? 'var(--ml-media-ink-on-light)'
                            : 'var(--ml-color-text-primary)',
                        }}
                      >
                        {cap.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {canEdit && (
              <div
                style={{
                  marginTop: '2rem',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '1rem',
                }}
              >
                <button
                  onClick={() => {
                    setIsExpanded(false);
                    setLocalCapabilities(member.capabilities || []);
                    setLocalRole(member.role || 'staff');
                  }}
                  style={{
                    padding: '0.6rem 1.25rem',
                    background: 'none',
                    border: 'none',
                    color: 'var(--ml-color-text-muted, #666)',
                    fontWeight: '600',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={isSaving || !canSaveRole}
                  style={{
                    padding: '0.6rem 1.5rem',
                    background: 'var(--ml-media-overlay-dark)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '0.8rem',
                    cursor: isSaving || !canSaveRole ? 'not-allowed' : 'pointer',
                    opacity: isSaving || !canSaveRole ? 0.7 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  {isSaving && <Loader2 size={14} className="animate-spin" />}
                  Save Changes
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);
