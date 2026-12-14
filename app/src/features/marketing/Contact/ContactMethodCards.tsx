import React from 'react';
import { motion } from 'framer-motion';
import { Mail, MapPin } from 'lucide-react';
import { contactTheme as t } from './contactStyles';

interface ContactMethod {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtext: string;
  href: string | null;
}

interface ContactMethodCardsProps {
  hoveredMethod: number | null;
  setHoveredMethod: (index: number | null) => void;
}

const contactMethods: ContactMethod[] = [
  {
    icon: <Mail size={26} color={t.gold} />,
    label: 'Email Us',
    value: 'contact@mindlight.studio',
    subtext: 'We reply within 24 hours.',
    href: 'mailto:contact@mindlight.studio',
  },
  {
    icon: <MapPin size={26} color={t.gold} />,
    label: 'Visit Us',
    value: 'Los Angeles, CA',
    subtext: 'By appointment. Email us to set a time.',
    href: null,
  },
];

const ContactMethodCards: React.FC<ContactMethodCardsProps> = ({
  hoveredMethod,
  setHoveredMethod,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.3 }}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '1.5rem',
        maxWidth: '800px',
        margin: '4rem auto 0',
        padding: '0 2rem',
      }}
    >
      {contactMethods.map((method, i) => (
        <motion.a
          key={i}
          href={method.href}
          onMouseEnter={() => setHoveredMethod(i)}
          onMouseLeave={() => setHoveredMethod(null)}
          whileHover={{ y: -4 }}
          transition={{ duration: 0.2 }}
          style={{
            display: 'block',
            padding: '2rem 1.5rem',
            background: t.panel,
            border: `1px solid ${hoveredMethod === i ? t.goldEdge : t.line}`,
            borderRadius: '20px',
            textDecoration: 'none',
            textAlign: 'center',
            transition: 'all 0.3s ease',
            cursor: method.href ? 'pointer' : 'default',
            boxShadow: hoveredMethod === i ? '0 12px 30px rgba(26, 26, 24, 0.06)' : 'none',
          }}
        >
          <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'center' }}>
            {method.icon}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              letterSpacing: '0.2em',
              color: t.muted,
              textTransform: 'uppercase',
              marginBottom: '0.5rem',
            }}
          >
            {method.label}
          </div>
          <div
            style={{
              fontSize: '1rem',
              fontWeight: '700',
              color: hoveredMethod === i ? t.goldLabel : t.ink,
              marginBottom: '0.75rem',
              transition: 'color 0.3s ease',
            }}
          >
            {method.value}
          </div>
          <div
            style={{
              fontSize: '0.8rem',
              color: t.muted,
              lineHeight: '1.5',
              fontWeight: '400',
            }}
          >
            {method.subtext}
          </div>
        </motion.a>
      ))}
    </motion.div>
  );
};

export default ContactMethodCards;
