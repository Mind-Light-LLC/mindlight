import React from 'react';
import { motion } from 'framer-motion';
import Checkbox from '@components/ui/Checkbox';
import { PhoneField, isValidUsPhone } from './PhoneField';
import { UsStateSelect } from '@components/ui/UsStateSelect';

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.75rem',
  borderRadius: '10px',
  border: '1px solid rgba(0,0,0,0.1)',
  fontSize: '0.85rem',
  fontFamily: '"Manrope", sans-serif',
  outline: 'none',
  background: 'var(--ml-glass-surface-bg)',
  boxSizing: 'border-box',
};

const BeneficiaryAddForm = ({ addForm, setAddForm, handleAddBeneficiary, setShowAddForm }) => {
  const phoneInvalid = addForm.phone.trim() !== '' && !isValidUsPhone(addForm.phone);
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '20px',
        padding: '1.5rem',
        border: '1px solid rgba(0,0,0,0.06)',
      }}
    >
      <h4
        style={{
          fontSize: '0.9rem',
          fontWeight: '800',
          margin: '0 0 1rem 0',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        Quick Add Beneficiary
      </h4>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: '0.75rem',
        }}
      >
        <input
          style={inputStyle}
          placeholder="First Name *"
          value={addForm.first_name}
          onChange={(e) => setAddForm({ ...addForm, first_name: e.target.value })}
        />
        <input
          style={inputStyle}
          placeholder="Last Name"
          value={addForm.last_name}
          onChange={(e) => setAddForm({ ...addForm, last_name: e.target.value })}
        />
        <input
          style={inputStyle}
          placeholder="Email"
          value={addForm.email}
          onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
        />
        <PhoneField
          aria-label="Phone"
          placeholder="Phone"
          value={addForm.phone}
          onChange={(phone) => setAddForm({ ...addForm, phone })}
          style={inputStyle}
        />
        <input
          style={inputStyle}
          placeholder="City"
          value={addForm.city}
          onChange={(e) => setAddForm({ ...addForm, city: e.target.value })}
        />
        <UsStateSelect
          aria-label="State"
          placeholder="State"
          value={addForm.state}
          onChange={(state) => setAddForm({ ...addForm, state })}
          style={{ width: '100%' }}
        />
      </div>
      {/* Confidential is a person-level flag on the spine: a restricted person is
          visible only to org leadership and the caseworker who owns one of their
          enrollments. Enforced in the database (public.can_see_person), not here. */}
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginTop: '0.75rem',
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #666)',
          cursor: 'pointer',
        }}
      >
        <Checkbox
          checked={Boolean(addForm.restricted)}
          onChange={(e) => setAddForm({ ...addForm, restricted: e.target.checked })}
          aria-label="Confidential person"
        />
        Confidential: only leadership and the assigned caseworker can see this person
      </label>
      {phoneInvalid ? (
        <p
          role="alert"
          style={{
            margin: '0.6rem 0 0',
            fontSize: '0.78rem',
            color: 'var(--ml-color-danger, #b3261e)',
          }}
        >
          Enter a 10-digit phone number.
        </p>
      ) : null}
      <div
        style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}
      >
        <button
          onClick={() => setShowAddForm(false)}
          style={{
            padding: '0.5rem 1rem',
            background: 'transparent',
            border: '1px solid rgba(0,0,0,0.1)',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: '700',
            cursor: 'pointer',
            color: 'var(--ml-color-text-muted, #666)',
          }}
        >
          Cancel
        </button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleAddBeneficiary}
          disabled={!addForm.first_name.trim() || phoneInvalid}
          style={{
            padding: '0.5rem 1rem',
            background:
              addForm.first_name.trim() && !phoneInvalid
                ? 'var(--ml-color-success)'
                : 'var(--ml-color-border-subtle)',
            border: 'none',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: '800',
            cursor: addForm.first_name.trim() && !phoneInvalid ? 'pointer' : 'not-allowed',
            color:
              addForm.first_name.trim() && !phoneInvalid ? '#000' : 'var(--ml-color-text-muted)',
          }}
        >
          Add
        </motion.button>
      </div>
    </motion.div>
  );
};

export default BeneficiaryAddForm;
