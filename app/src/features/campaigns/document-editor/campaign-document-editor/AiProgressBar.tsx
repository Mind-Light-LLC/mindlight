import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Loader2 } from 'lucide-react';

interface AiProgressBarProps {
  generateProgress: string;
  isGenerating: boolean;
}

const AiProgressBar = ({ generateProgress, isGenerating }: AiProgressBarProps) => (
  <AnimatePresence>
    {generateProgress && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        style={{
          padding: '0.5rem 1.25rem',
          background: isGenerating ? 'rgba(37, 99, 235,0.06)' : 'rgba(34,197,94,0.06)',
          borderBottom: '1px solid rgba(0,0,0,0.04)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.75rem',
          fontWeight: '600',
          color: isGenerating ? '#B8860B' : '#22c55e',
          flexShrink: 0,
        }}
      >
        {isGenerating && <Loader2 size={13} style={{ animation: 'cdeSpin 1s linear infinite' }} />}
        {!isGenerating && generateProgress.includes('success') && <CheckCircle2 size={13} />}
        {generateProgress}
      </motion.div>
    )}
  </AnimatePresence>
);

export default AiProgressBar;
