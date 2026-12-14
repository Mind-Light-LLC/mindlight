import React from 'react';
import { motion } from 'framer-motion';
import { User, Mail, Phone, Calendar, Briefcase, Building, Heart } from 'lucide-react';
import DatePicker from '@components/ui/DatePicker';
import CustomSelect from '@components/ui/CustomSelect';
import type { MyProfileEditable } from '../hooks/useMyProfileSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

const labelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem',
  fontSize: '0.75rem',
  fontWeight: 700,
  color: T.muted,
  marginBottom: '0.5rem',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.7rem 1rem',
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '12px',
  fontSize: '0.88rem',
  color: T.ink,
  background: T.card,
  outline: 'none',
  transition: 'border-color 0.2s',
  boxSizing: 'border-box',
};

type PanelProps = {
  profile: MyProfileEditable;
  onChange: (field: keyof MyProfileEditable, value: string) => void;
};

export function MyProfileAboutPanel({ profile, onChange }: PanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <p style={{ margin: 0, fontSize: '0.82rem', color: T.muted, lineHeight: 1.45 }}>
        Basic details you use across Mind Light. Your email stays tied to sign-in.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div>
          <label style={labelStyle}>
            <User size={13} style={{ color: T.gold }} />
            Full name
          </label>
          <input
            type="text"
            value={profile.full_name}
            onChange={(e) => onChange('full_name', e.target.value)}
            placeholder="Your name"
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>
            <Mail size={13} style={{ color: T.gold }} />
            Email
          </label>
          <input
            type="text"
            value={profile.email}
            disabled
            placeholder="you@org.com"
            style={{ ...inputStyle, background: T.surface }}
          />
        </div>
        <div>
          <label style={labelStyle}>
            <Phone size={13} style={{ color: T.gold }} />
            Phone
          </label>
          <input
            type="text"
            value={profile.phone}
            onChange={(e) => onChange('phone', e.target.value)}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>
            <Calendar size={13} style={{ color: T.gold }} />
            Birth date
          </label>
          <DatePicker
            value={profile.birth_date}
            onChange={(date: string) => onChange('birth_date', date)}
          />
        </div>
      </div>
    </motion.div>
  );
}

export function MyProfileWorkPanel({ profile, onChange }: PanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <p style={{ margin: 0, fontSize: '0.82rem', color: T.muted, lineHeight: 1.45 }}>
        How you show up internally. Phil can use this when tailoring workspaces to your role.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div>
          <label style={labelStyle}>
            <Briefcase size={13} style={{ color: T.gold }} />
            Job title
          </label>
          <input
            type="text"
            value={profile.job_title}
            onChange={(e) => onChange('job_title', e.target.value)}
            placeholder="e.g. Executive Director"
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>
            <Building size={13} style={{ color: T.gold }} />
            Department
          </label>
          <CustomSelect
            value={profile.department}
            onChange={(e) => onChange('department', e.target.value)}
            options={[
              { value: 'General', label: 'General / No Department' },
              { value: 'Executive', label: 'Executive Leadership' },
              { value: 'Operations', label: 'Operations' },
              { value: 'Finance', label: 'Finance' },
              { value: 'Marketing', label: 'Marketing & Comm' },
              { value: 'Engineering', label: 'Engineering' },
              { value: 'Product', label: 'Product' },
              { value: 'HR', label: 'Human Resources' },
              { value: 'Programs', label: 'Program Management' },
            ]}
            placeholder="Select department"
          >
            {null}
          </CustomSelect>
        </div>
      </div>
    </motion.div>
  );
}

export function MyProfileEmergencyPanel({ profile, onChange }: PanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <p style={{ margin: 0, fontSize: '0.82rem', color: T.muted, lineHeight: 1.45 }}>
        Private to your account (same visibility as the rest of your profile row). Phil only sees
        this in your own sessions to help with HR-style workflows when you ask.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
        <div>
          <label style={labelStyle}>
            <Heart size={13} style={{ color: T.gold }} />
            Emergency contact name
          </label>
          <input
            type="text"
            value={profile.emergency_contact_name}
            onChange={(e) => onChange('emergency_contact_name', e.target.value)}
            placeholder="Jane Doe"
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>
            <Phone size={13} style={{ color: T.gold }} />
            Emergency contact phone
          </label>
          <input
            type="text"
            value={profile.emergency_contact_phone}
            onChange={(e) => onChange('emergency_contact_phone', e.target.value)}
            style={inputStyle}
          />
        </div>
      </div>
    </motion.div>
  );
}
