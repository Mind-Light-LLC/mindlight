import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clapperboard,
  Settings,
  Clock,
  HardDrive,
  FolderOpen,
  Film,
  FileVideo,
  CheckCircle2,
  FolderPlus,
} from 'lucide-react';

// STYLES TO MATCH SCREENSHOT EXACTLY
const primaryTabContainerStyle = {
  background: '#fff',
  border: '1px solid #F3F4F6',
  borderRadius: '16px',
  padding: '0.5rem',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)',
  gap: '0.5rem',
  marginBottom: '1rem',
  boxShadow: '0 2px 10px rgba(0,0,0,0.01)',
};

const getPrimaryTabStyle = (isActive: boolean) => ({
  background: isActive ? '#fff' : 'transparent',
  border: isActive ? '1px solid #FDE68A' : '1px solid transparent',
  color: isActive ? '#D97706' : '#9CA3AF',
  boxShadow: isActive ? '0 2px 8px rgba(0,0,0,0.04)' : 'none',
  padding: '0.85rem 1.5rem',
  borderRadius: '12px',
  fontSize: '0.9rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.6rem',
  transition: 'all 0.2s',
});

const secondaryTabContainerStyle = {
  background: '#F9FAFB',
  borderRadius: '12px',
  padding: '0.4rem',
  display: 'flex',
  gap: '0.5rem',
  marginBottom: '2.5rem',
};

const getSecondaryTabStyle = (isActive: boolean) => ({
  background: isActive ? '#fff' : 'transparent',
  color: isActive ? '#D97706' : '#9CA3AF',
  boxShadow: isActive ? '0 2px 4px rgba(0,0,0,0.04)' : 'none',
  border: 'none',
  padding: '0.6rem 1.25rem',
  borderRadius: '8px',
  fontSize: '0.8rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  transition: 'all 0.2s',
});

const statCardStyle = {
  background: '#fff',
  borderRadius: '16px',
  padding: '1.5rem',
  border: '1px solid #F3F4F6',
  boxShadow: '0 2px 10px rgba(0,0,0,0.01)',
  display: 'flex',
  flexDirection: 'column' as const,
  justifyContent: 'space-between',
  minHeight: '120px',
};

/** Zero props. Its only prop was already unused, so nothing moved to context. */
const ClientPortalView = () => {
  const [primaryTab, setPrimaryTab] = useState('production');
  const [secondaryTab, setSecondaryTab] = useState('overview');

  return (
    <div
      style={{
        padding: '2rem',
        maxWidth: '1400px',
        margin: '0 auto',
        fontFamily: '"Manrope", sans-serif',
        background: '#FAFAFA',
        minHeight: '100vh',
      }}
    >
      {/* 1. MAIN HEADER (Like "Events & Ticketing") */}
      <h1
        style={{
          fontSize: '1.8rem',
          fontWeight: '900',
          color: '#111827',
          margin: '0 0 1.5rem 0',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          letterSpacing: '-0.5px',
        }}
      >
        <Clapperboard size={28} color="#D4AF37" /> Video Projects
      </h1>

      {/* 2. PRIMARY TAB BAR (Pill Container) */}
      <div style={primaryTabContainerStyle}>
        <button
          onClick={() => setPrimaryTab('production')}
          style={getPrimaryTabStyle(primaryTab === 'production')}
        >
          <Film size={16} /> Production
        </button>
        <button
          onClick={() => setPrimaryTab('deliverables')}
          style={getPrimaryTabStyle(primaryTab === 'deliverables')}
        >
          <HardDrive size={16} /> Deliverables
        </button>
        <button
          onClick={() => setPrimaryTab('settings')}
          style={getPrimaryTabStyle(primaryTab === 'settings')}
        >
          <Settings size={16} /> Settings
        </button>
      </div>

      {/* 3. SECONDARY TAB BAR */}
      <div style={secondaryTabContainerStyle}>
        <button
          onClick={() => setSecondaryTab('overview')}
          style={getSecondaryTabStyle(secondaryTab === 'overview')}
        >
          <Clock size={14} /> Overview
        </button>
        <button
          onClick={() => setSecondaryTab('assets')}
          style={getSecondaryTabStyle(secondaryTab === 'assets')}
        >
          <HardDrive size={14} /> Asset Vault
        </button>
      </div>

      <AnimatePresence mode="wait">
        {primaryTab === 'production' && secondaryTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {/* 4. KPI STATISTIC CARDS */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '1.25rem',
                marginBottom: '3rem',
              }}
            >
              <div style={statCardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '0.5rem',
                  }}
                >
                  <div style={{ background: '#FFFBEB', padding: '0.5rem', borderRadius: '8px' }}>
                    <FolderOpen size={16} color="#D4AF37" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#9CA3AF',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    TOTAL PROJECTS
                  </span>
                </div>
                <h2 style={{ fontSize: '2rem', fontWeight: 900, color: '#111827', margin: 0 }}>
                  0
                </h2>
              </div>

              <div style={statCardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '0.5rem',
                  }}
                >
                  <div style={{ background: '#EFF6FF', padding: '0.5rem', borderRadius: '8px' }}>
                    <Film size={16} color="#3B82F6" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#9CA3AF',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    ACTIVE IN PRODUCTION
                  </span>
                </div>
                <h2 style={{ fontSize: '2rem', fontWeight: 900, color: '#111827', margin: 0 }}>
                  0
                </h2>
              </div>

              <div style={statCardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '0.5rem',
                  }}
                >
                  <div style={{ background: '#ECFDF5', padding: '0.5rem', borderRadius: '8px' }}>
                    <CheckCircle2 size={16} color="#10B981" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#9CA3AF',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    DELIVERED VIDEOS
                  </span>
                </div>
                <h2 style={{ fontSize: '2rem', fontWeight: 900, color: '#111827', margin: 0 }}>
                  0
                </h2>
              </div>

              <div style={statCardStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '0.5rem',
                  }}
                >
                  <div style={{ background: '#F5F3FF', padding: '0.5rem', borderRadius: '8px' }}>
                    <FileVideo size={16} color="#8B5CF6" />
                  </div>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#9CA3AF',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    PENDING APPROVAL
                  </span>
                </div>
                <h2 style={{ fontSize: '2rem', fontWeight: 900, color: '#111827', margin: 0 }}>
                  0
                </h2>
              </div>
            </div>

            {/* 5. SECTION HEADER WITH CREATE BUTTON */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
              }}
            >
              <h3
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 800,
                  color: '#111827',
                  margin: 0,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                ACTIVE PROJECTS
              </h3>
              <button
                style={{
                  background: 'transparent',
                  border: '1px solid #D4AF37',
                  color: '#D4AF37',
                  padding: '0.5rem 1.25rem',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                + NEW PROJECT
              </button>
            </div>

            {/* 6. EMPTY STATE (Dashed Border) */}
            <div
              style={{
                border: '1px dashed #E5E7EB',
                borderRadius: '24px',
                padding: '5rem 2rem',
                textAlign: 'center',
                background: '#fff',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  background: '#FFFBEB',
                  padding: '1rem',
                  borderRadius: '16px',
                  marginBottom: '1.5rem',
                }}
              >
                <FolderPlus size={32} color="#D4AF37" />
              </div>
              <h3
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  color: '#111827',
                  margin: '0 0 0.5rem 0',
                }}
              >
                No Active Projects
              </h3>
              <p
                style={{
                  color: '#6B7280',
                  fontSize: '0.9rem',
                  margin: '0 0 2rem 0',
                  maxWidth: '400px',
                  lineHeight: 1.6,
                }}
              >
                Upload a brief, send a proposal, or review scopes entirely within the portal.
              </p>
              <button
                style={{
                  background: '#D4AF37',
                  border: 'none',
                  color: '#fff',
                  padding: '0.85rem 1.5rem',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                + Start First Project
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ClientPortalView;
