import {
  CheckCircle2,
  ClipboardList,
  Search,
  FileText,
  Lock,
  PartyPopper,
  Megaphone,
} from 'lucide-react';

export const ICON_MAP = {
  ClipboardList,
  Search,
  FileText,
  Lock,
  PartyPopper,
  Megaphone,
  CheckCircle2,
};

export const formatDate = (date) => {
  if (!date) return null;
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export const computeDuration = (start, end) => {
  if (!start || !end) return null;
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const days = Math.round((Number(e) - Number(s)) / (1000 * 60 * 60 * 24));
  if (days < 0) return 'Invalid range';
  if (days < 7) return `${days} day${days !== 1 ? 's' : ''}`;
  if (days < 30) return `${Math.round(days / 7)} week${Math.round(days / 7) !== 1 ? 's' : ''}`;
  const months = Math.round(days / 30);
  return `${months} month${months !== 1 ? 's' : ''}`;
};
