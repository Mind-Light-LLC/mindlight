import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  inputStyle,
  labelStyle,
  applyFocus,
  applyBlur,
  contactTheme as t,
  MESSAGE_PLACEHOLDER,
} from './contactStyles';

interface ContactFormData {
  name: string;
  organization: string;
  email: string;
  subject: string;
  message: string;
}

interface ContactFormStatus {
  type: string;
  message: string;
}

interface ContactFormProps {
  formData: ContactFormData;
  status: ContactFormStatus;
  loading: boolean;
  charCount: number;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

const ContactForm: React.FC<ContactFormProps> = ({
  formData,
  status,
  loading,
  charCount,
  onChange,
  onSubmit,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.5 }}
      style={{
        maxWidth: '650px',
        margin: '0 auto',
        padding: '0 2rem 8rem',
      }}
    >
      {/* Status Messages */}
      <AnimatePresence>
        {status.message && (
          <motion.div
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -10, height: 0 }}
            role="status"
            aria-live="polite"
            style={{
              padding: '1.25rem 1.75rem',
              marginBottom: '2.5rem',
              borderRadius: '16px',
              background:
                status.type === 'success' ? 'rgba(21, 128, 61, 0.06)' : 'rgba(185, 28, 28, 0.06)',
              color: status.type === 'success' ? '#15803D' : '#B91C1C',
              border: `1px solid ${status.type === 'success' ? 'rgba(21, 128, 61, 0.22)' : 'rgba(185, 28, 28, 0.22)'}`,
              textAlign: 'center',
              fontWeight: '500',
              fontSize: '0.9rem',
              lineHeight: '1.6',
            }}
          >
            {status.message}
          </motion.div>
        )}
      </AnimatePresence>

      <form
        onSubmit={onSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '2rem',
        }}
      >
        {/* Name + Org Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1.5rem',
          }}
        >
          <div>
            <label style={labelStyle}>
              Your Name <span style={{ color: t.goldLabel }}>*</span>
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={onChange}
              placeholder="Your name"
              required
              style={inputStyle}
              onFocus={applyFocus}
              onBlur={applyBlur}
            />
          </div>
          <div>
            <label style={labelStyle}>Organization</label>
            <input
              type="text"
              name="organization"
              value={formData.organization}
              onChange={onChange}
              placeholder="Optional"
              style={inputStyle}
              onFocus={applyFocus}
              onBlur={applyBlur}
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label style={labelStyle}>
            Email <span style={{ color: t.goldLabel }}>*</span>
          </label>
          <input
            type="email"
            name="email"
            value={formData.email}
            onChange={onChange}
            placeholder="you@organization.org"
            required
            style={inputStyle}
            onFocus={applyFocus}
            onBlur={applyBlur}
          />
        </div>

        {/* Subject */}
        <div>
          <label style={labelStyle}>Subject</label>
          <input
            type="text"
            name="subject"
            value={formData.subject}
            onChange={onChange}
            placeholder="What is this about?"
            style={inputStyle}
            onFocus={applyFocus}
            onBlur={applyBlur}
          />
        </div>

        {/* Message */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={labelStyle}>
              Message <span style={{ color: t.goldLabel }}>*</span>
            </label>
            <span
              style={{
                fontSize: '0.65rem',
                color: t.faint,
                fontWeight: '500',
              }}
            >
              {charCount > 0 && `${charCount} chars`}
            </span>
          </div>
          <textarea
            name="message"
            value={formData.message}
            onChange={onChange}
            rows={6}
            placeholder={MESSAGE_PLACEHOLDER}
            required
            style={{
              ...inputStyle,
              resize: 'none',
              lineHeight: '1.7',
            }}
            onFocus={applyFocus}
            onBlur={applyBlur}
          />
        </div>

        {/* Submit */}
        <motion.button
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.985 }}
          type="submit"
          disabled={loading}
          style={{
            padding: '1.2rem',
            background: loading ? 'rgba(26, 26, 24, 0.06)' : t.ink,
            color: loading ? t.faint : '#FFFFFF',
            border: 'none',
            borderRadius: '14px',
            fontSize: '0.8rem',
            fontWeight: '800',
            letterSpacing: '0.12em',
            cursor: loading ? 'not-allowed' : 'pointer',
            marginTop: '1rem',
            transition: 'all 0.3s ease',
            fontFamily: t.font,
          }}
        >
          {loading ? 'SENDING...' : 'SEND MESSAGE'}
        </motion.button>
      </form>
    </motion.div>
  );
};

export default ContactForm;
