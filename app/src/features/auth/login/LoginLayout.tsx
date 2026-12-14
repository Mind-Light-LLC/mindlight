import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import LoginWorkspaceShowcase from './LoginWorkspaceShowcase';
import AuthTrustFooter from '../shared/AuthTrustFooter';
import styles from './loginLayout.module.css';

export default function LoginLayout({
  children,
  error,
  heading = 'Sign in',
  subheading = "Access your organization's workspace.",
  showcaseMode = 'workspace',
}: {
  children: ReactNode;
  error: string | null;
  heading?: string;
  subheading?: string;
  showcaseMode?: 'workspace' | 'phone';
}) {
  return (
    <div className={styles.page}>
      <main className={styles.authColumn}>
        <header className={styles.brandHeader}>
          <Link to="/" className={styles.brandLink} aria-label="Mind Light home">
            <img
              src="/images/mind-light-mark-black.png"
              alt=""
              className={styles.brandLighthouse}
            />
            <img src="/images/mind-light-logo.svg" alt="Mind Light" className={styles.brandMark} />
          </Link>
        </header>

        <div className={styles.formShell}>
          <div className={styles.headingBlock}>
            <h1 className={styles.heading}>{heading}</h1>
            <p className={styles.subheading}>{subheading}</p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className={styles.formBody}
          >
            {children}
          </motion.div>

          <AnimatePresence>
            {error && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className={styles.errorAlert}
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AuthTrustFooter variant="login" />
      </main>

      <LoginWorkspaceShowcase mode={showcaseMode} />
    </div>
  );
}
