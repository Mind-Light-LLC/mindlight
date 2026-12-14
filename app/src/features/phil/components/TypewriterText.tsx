import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

type TypewriterTextProps = {
  text?: string;
  speed?: number;
  onComplete?: () => void;
  renderer?: (displayed: string) => React.ReactNode;
  className?: string;
};

/**
 * Renders text character by character. `onComplete` is invoked via ref so
 * unstable parent callbacks do not reset the animation every render.
 */
const TypewriterText = ({
  text = '',
  speed = 10,
  onComplete,
  renderer,
  className = '',
}: TypewriterTextProps) => {
  const [displayedText, setDisplayedText] = useState('');
  const [isComplete, setIsComplete] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    setDisplayedText('');
    setIsComplete(false);

    if (!text) {
      return undefined;
    }

    let index = 0;
    const interval = window.setInterval(() => {
      if (index < text.length) {
        const ch = text.charAt(index);
        index += 1;
        setDisplayedText((prev) => prev + ch);
      } else {
        window.clearInterval(interval);
        setIsComplete(true);
        onCompleteRef.current?.();
      }
    }, speed);

    return () => window.clearInterval(interval);
  }, [text, speed]);

  const content = renderer ? renderer(displayedText) : displayedText;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={className}>
      {content}
      {!isComplete && (
        <motion.span
          animate={{ opacity: [1, 0] }}
          transition={{ duration: 0.5, repeat: Infinity, repeatType: 'reverse' }}
          style={{
            display: 'inline-block',
            width: '2px',
            height: '1em',
            background: 'currentColor',
            marginLeft: '2px',
            verticalAlign: 'middle',
          }}
        />
      )}
    </motion.div>
  );
};

export default TypewriterText;
