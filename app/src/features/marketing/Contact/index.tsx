import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Navbar from '@components/ui/layout/Navbar';
import { emailApi } from '@api';
import { contactTheme as t, SUBMIT_SUCCESS, SUBMIT_ERROR } from './contactStyles';
import ContactMethodCards from './ContactMethodCards';
import ContactForm from './ContactForm';

const Contact = () => {
  const [formData, setFormData] = useState({
    name: '',
    organization: '',
    email: '',
    subject: '',
    message: '',
  });
  const [status, setStatus] = useState({ type: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [hoveredMethod, setHoveredMethod] = useState<number | null>(null);
  const [charCount, setCharCount] = useState(0);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === 'message') setCharCount(value.length);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: '', message: '' });

    try {
      // Route the submission to contact@mindlight.studio via the contact-form template.
      await emailApi.sendContactInquiry({
        name: formData.name,
        email: formData.email,
        organization: formData.organization,
        subject: formData.subject,
        message: formData.message,
      });

      setStatus({ type: 'success', message: SUBMIT_SUCCESS });
      setFormData({ name: '', organization: '', email: '', subject: '', message: '' });
      setCharCount(0);
    } catch (err) {
      console.error('Failed to send contact email:', err);
      setStatus({ type: 'error', message: SUBMIT_ERROR });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: t.bg,
        color: t.ink,
        fontFamily: t.font,
      }}
    >
      <Navbar />

      {/* ═══ HERO ═══ */}
      <div style={{ textAlign: 'center', padding: '160px 2rem 0' }}>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] }}
          style={{ maxWidth: '700px', margin: '0 auto' }}
        >
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: '700',
              letterSpacing: '0.25em',
              color: t.goldLabel,
              textTransform: 'uppercase',
              marginBottom: '1.5rem',
            }}
          >
            Get In Touch
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.5rem, 5vw, 4.5rem)',
              fontWeight: '200',
              letterSpacing: '-0.03em',
              marginBottom: '1.5rem',
              lineHeight: '1.1',
              color: t.ink,
            }}
          >
            Let&apos;s Talk.
          </h1>

          <p
            style={{
              fontSize: '1.15rem',
              color: t.muted,
              lineHeight: '1.8',
              fontWeight: '400',
              maxWidth: '520px',
              margin: '0 auto',
            }}
          >
            Whether you run a nonprofit, give to one, or just want to see what we are building, we
            would like to hear from you.
          </p>
        </motion.div>
      </div>

      {/* ═══ CONTACT METHOD CARDS ═══ */}
      <ContactMethodCards hoveredMethod={hoveredMethod} setHoveredMethod={setHoveredMethod} />

      {/* ═══ DIVIDER ═══ */}
      <div
        style={{
          maxWidth: '800px',
          margin: '5rem auto',
          padding: '0 2rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1.5rem',
        }}
      >
        <div style={{ flex: 1, height: '1px', background: t.line }} />
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: '600',
            letterSpacing: '0.2em',
            color: t.muted,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          Or, fill this out
        </span>
        <div style={{ flex: 1, height: '1px', background: t.line }} />
      </div>

      {/* ═══ CONTACT FORM ═══ */}
      <ContactForm
        formData={formData}
        status={status}
        loading={loading}
        charCount={charCount}
        onChange={handleChange}
        onSubmit={handleSubmit}
      />
    </div>
  );
};

export default Contact;
