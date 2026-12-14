import React from 'react';
import { motion } from 'framer-motion';

import { TOOLKIT_MODAL_TITLE } from './constants';
import ToolkitModalEntriesList from './components/ToolkitModalEntriesList';
import ToolkitModalFormFields from './formFields/ToolkitModalFormFields';
import { useToolkitManagementModal } from './hooks/useToolkitManagementModal';
import type { ToolkitManagementModalProps } from './types';

export const ToolkitManagementModal = ({
  type,
  data,
  onClose,
  onRefresh,
  nonprofitId,
}: ToolkitManagementModalProps) => {
  const {
    submitting,
    form,
    setForm,
    isEditing,
    searchQuery,
    searchResults,
    roster,
    nearby,
    loadingDiscovery,
    handleSearchProfiles,
    handleSelectProfile,
    handleSubmit,
    handleEdit,
    handleDelete,
    resetEditState,
  } = useToolkitManagementModal({ type, nonprofitId, onRefresh });

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,0.9)',
          backdropFilter: 'blur(20px)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        style={{
          width: '100%',
          maxWidth: '900px',
          maxHeight: '85vh',
          background: '#0a0a0a',
          border: '1px solid rgba(212, 175, 55, 0.3)',
          borderRadius: '40px',
          padding: '3.5rem',
          position: 'relative',
          overflowY: 'auto',
          boxShadow: '0 30px 60px rgba(0,0,0,0.5)',
          fontFamily: '"Manrope", sans-serif',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '2rem',
            right: '3rem',
            background: 'none',
            border: 'none',
            color: '#D4AF37',
            cursor: 'pointer',
            fontSize: '1.5rem',
            fontWeight: 'bold',
          }}
        >
          ×
        </button>

        <div style={{ marginBottom: '3.5rem' }}>
          <h2
            style={{
              fontSize: '1.4rem',
              color: '#D4AF37',
              letterSpacing: '4px',
              margin: 0,
              fontWeight: '900',
            }}
          >
            {TOOLKIT_MODAL_TITLE[type]}
          </h2>
          <div
            style={{ fontSize: '0.7rem', color: '#888', marginTop: '0.5rem', letterSpacing: '2px' }}
          >
            Manage your organization data
          </div>
        </div>

        <div
          style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) 1.55fr', gap: '4rem' }}
        >
          <div>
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
                  fontSize: '0.7rem',
                  color: '#D4AF37',
                  margin: 0,
                  opacity: 0.8,
                  letterSpacing: '2px',
                }}
              >
                // {isEditing ? 'EDIT ENTRY' : 'ADD NEW ENTRY'}
              </h3>
              {isEditing && (
                <button
                  type="button"
                  onClick={resetEditState}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#666',
                    cursor: 'pointer',
                    fontSize: '0.6rem',
                    textDecoration: 'underline',
                  }}
                >
                  CANCEL EDIT
                </button>
              )}
            </div>
            <form
              onSubmit={(e) => void handleSubmit(e)}
              style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}
            >
              <ToolkitModalFormFields
                type={type}
                form={form}
                setForm={setForm}
                volunteers={{
                  searchQuery,
                  searchResults,
                  handleSearchProfiles,
                  handleSelectProfile,
                  roster,
                  nearby,
                  loadingDiscovery,
                }}
              />
              <button
                disabled={submitting}
                type="submit"
                className="glass-button bubbliefied gold"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  marginTop: '1.2rem',
                  padding: '1.2rem',
                }}
              >
                {submitting ? 'SAVING...' : isEditing ? 'SAVE CHANGES' : 'SAVE ENTRY'}
              </button>
            </form>
          </div>

          <ToolkitModalEntriesList
            type={type}
            data={data}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        </div>
      </motion.div>
    </div>
  );
};
