import type { LucideIcon } from 'lucide-react';

/* ─── Separator ─── */
export const Sep = () => (
  <div
    style={{
      width: '1px',
      height: '20px',
      background: 'rgba(0,0,0,0.08)',
      margin: '0 0.2rem',
      flexShrink: 0,
    }}
  />
);

/* ─── Toolbar Button ─── */
interface TBtnProps {
  icon: LucideIcon;
  isActive?: boolean;
  onClick: () => void;
  title: string;
  size?: number;
}

export const TBtn = ({ icon: Icon, isActive, onClick, title, size = 15 }: TBtnProps) => (
  <button
    onMouseDown={(e) => {
      e.preventDefault();
      onClick();
    }}
    title={title}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '30px',
      height: '30px',
      borderRadius: '6px',
      border: 'none',
      background: isActive ? 'rgba(37, 99, 235,0.15)' : 'transparent',
      color: isActive ? '#B8860B' : '#555',
      cursor: 'pointer',
      transition: 'all 0.15s',
    }}
  >
    <Icon size={size} />
  </button>
);
