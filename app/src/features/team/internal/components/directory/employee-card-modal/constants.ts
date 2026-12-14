export const ROLE_COLORS = {
  founder: '#D4AF37',
  executive_director: '#E67E22',
  director: '#3498DB',
  admin: '#E74C3C',
  manager: '#9B59B6',
  staff: '#27AE60',
  volunteer: '#95A5A6',
  intern: '#1ABC9C',
  board_member: '#E74C3C',
};

export const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};
