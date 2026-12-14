import { Link2, Utensils, Car, Shirt, Music, Gift } from 'lucide-react';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';

export const FEATURE_ICONS = {
  dress_code: Shirt,
  food: Utensils,
  parking: Car,
  playlist: Music,
  custom_link: Link2,
  raffle: Gift,
};

export const inputStyle = {
  width: '100%',
  background: T.bgSurface,
  border: '1.5px solid #e8e8e8',
  borderRadius: '14px',
  padding: '0.9rem 1rem',
  color: T.ink,
  fontSize: '0.95rem',
  fontFamily: '"Inter", sans-serif',
  outline: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  boxSizing: 'border-box' as const,
};

export const labelStyle = {
  fontSize: '0.75rem',
  color: T.muted,
  fontWeight: '700',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: '0.5rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem',
};

export const sectionStyle = {
  background: T.card,
  borderRadius: '20px',
  border: '1px solid T.borderSubtle',
  padding: '1.5rem',
  marginBottom: '1rem',
};
