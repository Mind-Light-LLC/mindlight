import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { SolutionSlug } from './solutionLandingPageData';
import { SOLUTION_FAQS } from './solutionFaqData';
import styles from './solutionLandingPage.module.css';

export interface SolutionFaqSectionProps {
  slug: SolutionSlug;
}

const FAQ_EASE = [0.22, 1, 0.36, 1] as const;

export function SolutionFaqSection({ slug }: SolutionFaqSectionProps): JSX.Element {
  const items = SOLUTION_FAQS[slug];
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setOpenId(null);
  }, [slug]);

  return (
    <section
      className={styles.faqSection}
      aria-labelledby={`solution-faq-heading-${slug}`}
      data-testid={`solution-faq-${slug}`}
    >
      <div className={styles.inner}>
        <h2 id={`solution-faq-heading-${slug}`} className={styles.faqHeading}>
          FAQs
        </h2>

        <div className={styles.faqList}>
          {items.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `solution-faq-panel-${item.id}`;
            return (
              <div key={item.id} className={styles.faqRow}>
                <button
                  type="button"
                  className={styles.faqTrigger}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                >
                  <span className={styles.faqQuestion}>{item.question}</span>
                  <ChevronDown
                    size={18}
                    className={`${styles.faqChevron} ${isOpen ? styles.faqChevronOpen : ''}`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.28, ease: FAQ_EASE }}
                      className={styles.faqAnswerWrap}
                    >
                      <p className={styles.faqAnswer}>{item.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
