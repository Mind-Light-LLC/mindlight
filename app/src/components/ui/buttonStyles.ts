export const getGlassButtonStyle = ({
  tone = 'gold',
  fullWidth = false,
}: {
  tone?: 'gold' | 'dark';
  fullWidth?: boolean;
} = {}) => {
  const common = {
    width: fullWidth ? '100%' : 'auto',
    borderRadius: '999px',
    backdropFilter: 'blur(24px) saturate(170%)',
    WebkitBackdropFilter: 'blur(24px) saturate(170%)',
    border: '1px solid rgba(255,255,255,0.24)',
    boxShadow:
      '0 16px 38px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -12px 20px rgba(117,86,4,0.08)',
  } as const;

  if (tone === 'dark') {
    return {
      ...common,
      color: '#F5EFE0',
      border: '1px solid rgba(255,255,255,0.14)',
      background: 'linear-gradient(180deg, rgba(26, 26, 32, 0.84) 0%, rgba(12, 12, 18, 0.76) 100%)',
      boxShadow:
        '0 16px 38px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.1), inset 0 -12px 20px rgba(0,0,0,0.12)',
    } as const;
  }

  return {
    ...common,
    color: '#1a1a1a',
    border: '1px solid rgba(212,175,55,0.32)',
    background:
      'linear-gradient(135deg, rgba(255, 248, 224, 0.92) 0%, rgba(244, 208, 80, 0.92) 42%, rgba(212, 175, 55, 0.88) 100%)',
  } as const;
};
