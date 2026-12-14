import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, Users, Database, Globe, Activity, Zap, CreditCard, Cpu } from 'lucide-react';
import { PhilModelObservatory } from '@/features/admin-telemetry';
import ClaimsQueue from './ClaimsQueue';

const TABS = [
  { id: 'claims', label: 'Claims Queue', icon: Users },
  { id: 'phil_model', label: 'Phil v4.0 Model', icon: Cpu },
  { id: 'master_db', label: 'Global DB', icon: Database },
  { id: 'activity', label: 'System Logs', icon: Activity },
];

const PlatformAdminView = () => {
  const [activeTab, setActiveTab] = useState('claims');

  return (
    <div style={{ paddingBottom: '4rem', fontFamily: '"Manrope", sans-serif' }}>
      {/* HEADER SECTION */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          marginBottom: '3rem',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'rgba(0,0,0,0.03)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={24} color="#000" />
          </div>
          <div>
            <h1
              style={{
                fontSize: '2rem',
                fontWeight: '800',
                color: '#1a1a1a',
                margin: 0,
                letterSpacing: '-0.5px',
              }}
            >
              Admin HQ
            </h1>
            <p style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.2rem' }}>
              Root-level platform orchestration and trust verification
            </p>
          </div>
        </div>
      </div>

      {/* COMMAND CENTER GRID */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'revert',
          gridAutoFlow: 'column',
          gridAutoColumns: 'minmax(0, 1fr)',
          gap: '1.5rem',
          marginBottom: '3rem',
        }}
      >
        {[
          {
            label: 'Platform Revenue',
            value: '$12,450',
            trend: '+14% MRR',
            icon: CreditCard,
            color: '#22C55E',
          },
          {
            label: 'Active Workspaces',
            value: '84',
            trend: '4 pending claims',
            icon: Globe,
            color: '#3B82F6',
          },
          {
            label: 'System Health',
            value: '100%',
            trend: 'All APIs operational',
            icon: Zap,
            color: '#D4AF37',
          },
        ].map((stat, i) => (
          <motion.div
            key={i}
            whileHover={{ y: -4, boxShadow: '0 12px 32px rgba(0,0,0,0.06)' }}
            style={{
              background: 'rgba(255,255,255,0.7)',
              backdropFilter: 'blur(24px)',
              border: '1px solid rgba(255,255,255,0.8)',
              borderRadius: '24px',
              padding: '1.5rem',
              position: 'relative',
              overflow: 'hidden',
              boxShadow: '0 4px 16px rgba(0,0,0,0.02)',
            }}
          >
            <div style={{ position: 'absolute', top: '-10px', right: '-10px', opacity: 0.1 }}>
              <stat.icon size={100} color={stat.color} />
            </div>
            <div
              style={{
                fontSize: '0.8rem',
                fontWeight: '700',
                color: '#888',
                textTransform: 'uppercase',
                letterSpacing: '1px',
              }}
            >
              {stat.label}
            </div>
            <div
              style={{
                fontSize: '2.5rem',
                fontWeight: '800',
                color: '#1a1a1a',
                margin: '0.5rem 0',
              }}
            >
              {stat.value}
            </div>
            <div style={{ fontSize: '0.8rem', fontWeight: '600', color: stat.color }}>
              {stat.trend}
            </div>
          </motion.div>
        ))}
      </div>

      {/* DASHBOARD TABS */}
      <div
        style={{
          display: 'flex',
          gap: '1rem',
          marginBottom: '2rem',
          borderBottom: '1px solid rgba(0,0,0,0.08)',
          paddingBottom: '1rem',
        }}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: isActive ? '#000' : 'transparent',
                color: isActive ? '#fff' : '#666',
                border: 'none',
                padding: '0.75rem 1.25rem',
                borderRadius: '12px',
                fontSize: '0.85rem',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s',
              }}
            >
              <tab.icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT */}
      <div style={{ position: 'relative' }}>
        <AnimatePresence mode="wait">
          {activeTab === 'claims' && (
            <motion.div
              key="claims"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <ClaimsQueue />
            </motion.div>
          )}

          {activeTab === 'phil_model' && (
            <motion.div
              key="phil_model"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <PhilModelObservatory theme="light" />
            </motion.div>
          )}

          {activeTab === 'master_db' && (
            <motion.div
              key="master_db"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              style={{
                background: '#fff',
                borderRadius: '24px',
                padding: '4rem 2rem',
                textAlign: 'center',
                border: '1px dashed rgba(0,0,0,0.1)',
              }}
            >
              <Database size={48} color="#ccc" style={{ marginBottom: '1rem' }} />
              <h3
                style={{
                  fontSize: '1.2rem',
                  fontWeight: '700',
                  color: '#1a1a1a',
                  marginBottom: '0.5rem',
                }}
              >
                Global Database Access
              </h3>
              <p style={{ color: '#666', fontSize: '0.9rem', maxWidth: '400px', margin: '0 auto' }}>
                Directly interact with system-wide nonprofit records, user profiles, and event
                schemas. (Feature currently locked out).
              </p>
            </motion.div>
          )}

          {activeTab === 'activity' && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              style={{
                background: '#fff',
                borderRadius: '24px',
                padding: '4rem 2rem',
                textAlign: 'center',
                border: '1px dashed rgba(0,0,0,0.1)',
              }}
            >
              <Activity size={48} color="#ccc" style={{ marginBottom: '1rem' }} />
              <h3
                style={{
                  fontSize: '1.2rem',
                  fontWeight: '700',
                  color: '#1a1a1a',
                  marginBottom: '0.5rem',
                }}
              >
                System Wide Logs
              </h3>
              <p style={{ color: '#666', fontSize: '0.9rem', maxWidth: '400px', margin: '0 auto' }}>
                Trace API calls, webhook deliveries, and raw audit streams from production. (Feature
                currently locked out).
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default PlatformAdminView;
