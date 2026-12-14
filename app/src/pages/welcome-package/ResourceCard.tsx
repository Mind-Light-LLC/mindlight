import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import type { WelcomeResource } from './types';

interface ResourceCardProps {
  res: WelcomeResource;
  i: number;
}

const ResourceCard = ({ res, i }: ResourceCardProps) => {
  return (
    <motion.a
      key={res.title}
      href={res.url}
      target={res.url.startsWith('http') ? '_blank' : '_self'}
      rel="noopener noreferrer"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.2 + i * 0.1 }}
      whileHover={{
        scale: 1.02,
        borderColor: res.color,
        background: `${res.color}05`,
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: '2.5rem',
        background: 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '32px',
        textDecoration: 'none',
        transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
        backdropFilter: 'blur(20px)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '1.5rem',
          right: '1.5rem',
          fontSize: '0.65rem',
          fontWeight: '900',
          color: res.color,
          letterSpacing: '1px',
          background: `${res.color}15`,
          padding: '0.25rem 0.75rem',
          borderRadius: '4px',
        }}
      >
        {res.tag}
      </div>

      <div
        style={{
          width: '60px',
          height: '60px',
          background: `${res.color}12`,
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '2rem',
          color: res.color,
          boxShadow: `0 10px 30px ${res.color}15`,
        }}
      >
        {res.icon}
      </div>

      <h3
        style={{
          fontSize: '1.5rem',
          fontWeight: '800',
          color: '#fff',
          marginBottom: '0.75rem',
        }}
      >
        {res.title}
      </h3>

      <p
        style={{
          fontSize: '1rem',
          color: 'rgba(255,255,255,0.4)',
          lineHeight: '1.6',
          flex: 1,
          marginBottom: '2rem',
        }}
      >
        {res.desc}
      </p>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          color: res.color,
          fontSize: '0.9rem',
          fontWeight: '800',
          textTransform: 'uppercase',
          letterSpacing: '1px',
        }}
      >
        Launch Protocol <ArrowRight className="w-4 h-4" />
      </div>
    </motion.a>
  );
};

export default ResourceCard;
