import { ToggleLeft, ToggleRight, Check } from 'lucide-react';

export const EmployeeStatusControl = ({
  isOwner,
  isSelf,
  status,
  isUpdating,
  handleStatusToggle,
}) =>
  (isOwner || isSelf) && (
    <div
      style={{
        marginTop: '1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '1rem 1.25rem',
        background: status === 'active' ? 'rgba(39, 174, 96, 0.05)' : 'rgba(230, 126, 34, 0.05)',
        borderRadius: '16px',
        border: `1px solid ${status === 'active' ? 'rgba(39, 174, 96, 0.15)' : 'rgba(230, 126, 34, 0.15)'}`,
      }}
    >
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.9rem',
            fontWeight: '700',
            color: status === 'active' ? 'var(--ml-color-success)' : 'var(--ml-color-warning)',
          }}
        >
          {status === 'active' ? <Check size={16} /> : null}
          {status === 'active' ? 'Account Active' : 'Account Inactive'}
        </div>
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #888)',
            marginTop: '0.2rem',
          }}
        >
          {status === 'active'
            ? 'User has full access to the platform.'
            : 'User access is currently suspended.'}
        </div>
      </div>
      {isOwner && (
        <button
          onClick={handleStatusToggle}
          disabled={isUpdating}
          style={{
            background: 'none',
            border: 'none',
            cursor: isUpdating ? 'wait' : 'pointer',
            color: status === 'active' ? 'var(--ml-color-success)' : '#888',
            display: 'flex',
            alignItems: 'center',
            opacity: isUpdating ? 0.5 : 1,
            padding: '0.5rem',
            marginRight: '-0.5rem',
          }}
        >
          {status === 'active' ? <ToggleRight size={32} /> : <ToggleLeft size={32} />}
        </button>
      )}
    </div>
  );
