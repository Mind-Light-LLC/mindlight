import React from 'react';
import { motion } from 'framer-motion';

const SIZE_MAP = {
  sm: { width: 36, height: 20, thumb: 14, padding: 3 },
  md: { width: 44, height: 24, thumb: 18, padding: 3 },
};

const SettingSwitch = ({
  checked,
  onChange,
  size = 'md',
  disabled = false,
  activeColor = '#D4AF37',
  inactiveColor = 'rgba(0,0,0,0.08)',
  activeShadow = '0 2px 8px rgba(212,175,55,0.3)',
  ariaLabel,
}) => {
  const config = SIZE_MAP[size] || SIZE_MAP.md;
  const thumbOffset = checked ? config.width - config.thumb - config.padding : config.padding;
  // Centre the thumb with a static `top` rather than `top: 50%` + translateY(-50%):
  // framer-motion writes the whole `transform` property from its own x/y values, so a
  // hand-written translateY in `style` is silently dropped and the thumb hangs off the
  // bottom of the track.
  const thumbTop = (config.height - config.thumb) / 2;

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      style={{
        width: `${config.width}px`,
        height: `${config.height}px`,
        borderRadius: `${config.height}px`,
        border: 'none',
        padding: 0,
        cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative',
        background: checked ? activeColor : inactiveColor,
        opacity: disabled ? 0.6 : 1,
        transition: 'background 0.25s ease, opacity 0.25s ease',
        boxShadow: checked ? activeShadow : 'none',
      }}
    >
      <motion.div
        animate={{ x: thumbOffset }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        style={{
          width: `${config.thumb}px`,
          height: `${config.thumb}px`,
          borderRadius: '50%',
          background: '#fff',
          position: 'absolute',
          top: `${thumbTop}px`,
          left: 0,
          boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
        }}
      />
    </motion.button>
  );
};

export default SettingSwitch;
