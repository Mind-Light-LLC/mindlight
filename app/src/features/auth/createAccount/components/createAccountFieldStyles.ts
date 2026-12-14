import React from 'react';

export const DISPLAY_FONT_STACK =
  '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

/** Body / form stack — matches Dashboard create-account chrome (Manrope shell). */
export const AUTH_UI_FONT_STACK =
  '"Manrope", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 13px',
  background: '#fff',
  border: '1px solid #dddbda',
  borderRadius: '10px',
  color: '#181818',
  fontSize: '14px',
  outline: 'none',
  transition: 'border 0.15s ease, box-shadow 0.15s ease',
  boxSizing: 'border-box',
};

export const labelStyle: React.CSSProperties = {
  display: 'block',
  fontFamily: AUTH_UI_FONT_STACK,
  color: '#3e3e3c',
  fontSize: '12px',
  marginBottom: '6px',
  fontWeight: 500,
};

/** OTP single-field entry — proportional Manrope (no monospace / no wide-tracking “PIN” look). */
export const otpCodeFieldStyle: React.CSSProperties = {
  ...inputStyle,
  fontFamily: AUTH_UI_FONT_STACK,
  fontSize: '15px',
  fontWeight: 500,
};

/** Scoped styles for `#ml-create-otp` (placeholder + hover/focus like `.ml-signup-input`). */
export const OTP_EMAIL_INPUT_CSS = `
  #ml-create-otp::placeholder {
    color: #9ca3af;
    font-weight: 400;
    letter-spacing: normal;
  }
  #ml-create-otp:hover:not(:disabled):not(:focus) {
    border-color: #c7c3ba;
  }
  #ml-create-otp:focus {
    border-color: #D4AF37;
    box-shadow: 0 0 0 3px rgba(212, 175, 55, 0.18);
  }
`;
