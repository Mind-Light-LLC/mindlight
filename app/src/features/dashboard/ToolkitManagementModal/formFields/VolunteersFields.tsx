import React from 'react';
import { motion } from 'framer-motion';

import CustomSelect from '@components/ui/CustomSelect';
import { modalInputStyle } from '../../styles';

import VolunteerSearchResultItem from '../components/VolunteerSearchResultItem';
import type { VolunteersFieldsProps } from '../types';

const VolunteersFields = ({
  form,
  setForm,
  searchQuery,
  searchResults,
  handleSearchProfiles,
  handleSelectProfile,
  roster,
  nearby,
  loadingDiscovery,
}: VolunteersFieldsProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
    <div style={{ position: 'relative' }}>
      <input
        required
        placeholder="SEARCH RECRUITS BY NAME..."
        value={searchQuery}
        onChange={(e) => void handleSearchProfiles(e.target.value)}
        style={{ ...modalInputStyle, fontSize: '0.9rem', padding: '1.4rem' }}
      />
      {searchResults.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 100,
            background: '#0a0a0a',
            border: '2px solid rgba(212, 175, 55, 0.4)',
            borderRadius: '16px',
            overflow: 'hidden',
            marginTop: '8px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.8)',
          }}
        >
          {searchResults.map((p) => (
            <VolunteerSearchResultItem key={p.id} p={p} onClick={() => handleSelectProfile(p)} />
          ))}
        </div>
      )}
    </div>

    {!searchQuery && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.2rem',
            }}
          >
            <h4
              style={{
                fontSize: '0.7rem',
                color: '#888',
                letterSpacing: '3px',
                margin: 0,
              }}
            >
              // ACTIVE ROSTER PERSONNEL
            </h4>
            <span
              style={{
                fontSize: '0.6rem',
                color: '#666',
                background: 'rgba(255,255,255,0.05)',
                padding: '0.2rem 0.6rem',
                borderRadius: '4px',
              }}
            >
              {roster.length} DEP. PERSONNEL
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
              gap: '1rem',
            }}
          >
            {loadingDiscovery ? (
              <div style={{ opacity: 0.3, fontSize: '0.7rem', gridColumn: '1/-1' }}>
                SYNCING CENTRAL LOGS...
              </div>
            ) : roster.length === 0 ? (
              <div style={{ opacity: 0.3, fontSize: '0.7rem', gridColumn: '1/-1' }}>
                NO ENROLLED PERSONNEL IN THIS SECTOR
              </div>
            ) : (
              roster.map((p) => (
                <VolunteerSearchResultItem
                  key={p.id}
                  p={p}
                  onClick={() => handleSelectProfile(p)}
                />
              ))
            )}
          </div>
        </div>

        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.2rem',
            }}
          >
            <h4
              style={{
                fontSize: '0.7rem',
                color: '#D4AF37',
                letterSpacing: '3px',
                margin: 0,
              }}
            >
              // SPATIAL DISCOVERY: LOS ANGELES HUB
            </h4>
            <span
              style={{
                fontSize: '0.6rem',
                color: '#D4AF37',
                background: 'rgba(212,175,55,0.1)',
                padding: '0.2rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid rgba(212,175,55,0.2)',
              }}
            >
              AVAILABLE IN YOUR ZONE
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
              gap: '1.2rem',
            }}
          >
            {nearby.map((p) => (
              <VolunteerSearchResultItem
                key={p.id}
                p={p}
                onClick={() => handleSelectProfile(p)}
                isDiscovery
              />
            ))}
          </div>
        </div>
      </div>
    )}

    {form.profile_id && (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          padding: '1.5rem',
          background: 'rgba(212,175,55,0.05)',
          borderRadius: '16px',
          border: '1px solid rgba(212,175,55,0.2)',
        }}
      >
        <div style={{ fontSize: '0.6rem', color: '#D4AF37', marginBottom: '1rem' }}>
          DEPLOYMENT LOG FOR: {String(form._volunteer_name ?? '')}
        </div>
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
          <input
            type="number"
            placeholder="HOURS"
            value={String(form.hours ?? '')}
            onChange={(e) => setForm({ ...form, hours: e.target.value })}
            style={modalInputStyle}
          />
          <CustomSelect
            value={String(form.status ?? 'pending')}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            style={modalInputStyle}
          >
            <option value="pending">PENDING</option>
            <option value="verified">VERIFIED</option>
            <option value="disputed">DISPUTED</option>
          </CustomSelect>
        </div>
        <textarea
          placeholder="VERIFICATION NOTES"
          value={String(form.notes ?? '')}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          style={{ ...modalInputStyle, minHeight: '80px', resize: 'none' }}
        />
      </motion.div>
    )}
  </div>
);

export default VolunteersFields;
