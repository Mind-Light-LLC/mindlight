import React from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MotionConfig } from 'framer-motion';
import { QueryClientProvider } from '@tanstack/react-query';
import { useInRouterContext, useLocation } from 'react-router';
import { I18nProvider } from '@/i18n';
import { ThemeProvider, useTheme } from '@contexts/ThemeContext';
import { SoundProvider } from '@contexts/SoundContext';
import { DeviceProvider } from '@contexts/DeviceContext';
import { UserProfileProvider } from '@contexts/UserProfileContext';
import { AuthProvider } from '@contexts/AuthContext';
import { UnsavedChangesProvider } from '@contexts/UnsavedChangesContext';
import { ToastProvider } from '@components/ui/Toast';
import { ConfirmDialogProvider } from '@components/ui/ConfirmDialog';
import { AlertDialogProvider } from '@components/ui/AlertDialog';
import { PromptDialogProvider } from '@components/ui/PromptDialog';
import { CalendlyProvider } from '@contexts/CalendlyContext';
import { appQueryClient } from '@/app/queryClient';
import { ProfileSync } from '@/app/ProfileSync';
import { AppContent } from '@/app/AppContent';

const NON_MARKETING_WARMUP_PREFIXES = [
  '/dashboard',
  '/manage',
  '/login',
  '/create-account',
  '/onboarding',
  '/claim',
  '/join',
  '/pending-claim',
  '/access-retry',
  '/access-pending',
  '/no-workspace',
  '/logged-out',
  '/reset-password',
  '/auth',
  '/status',
  '/welcome',
  '/funder',
] as const;

export function shouldWarmCalendlyOnIdle(pathname: string): boolean {
  const cleanPathname = (pathname || '/').split(/[?#]/)[0] || '/';
  for (const prefix of NON_MARKETING_WARMUP_PREFIXES) {
    if (cleanPathname === prefix || cleanPathname.startsWith(`${prefix}/`)) {
      return false;
    }
  }
  return true;
}

function RouterLocationCalendlyProvider({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <CalendlyProvider warmOnIdle={!import.meta.env.VITEST && shouldWarmCalendlyOnIdle(pathname)}>
      {children}
    </CalendlyProvider>
  );
}

function RouteScopedCalendlyProvider({ children }: { children: React.ReactNode }) {
  const inRouterContext = useInRouterContext();
  if (inRouterContext) {
    return <RouterLocationCalendlyProvider>{children}</RouterLocationCalendlyProvider>;
  }
  const fallbackPathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  return (
    <CalendlyProvider
      warmOnIdle={!import.meta.env.VITEST && shouldWarmCalendlyOnIdle(fallbackPathname)}
    >
      {children}
    </CalendlyProvider>
  );
}

function AppModeSwitch() {
  return <AppContent />;
}

function ThemedShell({ children }: { children: React.ReactNode }) {
  const { themeMode } = useTheme();
  return <div className={`App ${themeMode}-mode`}>{children}</div>;
}

/**
 * Top-level provider stack: query client, theme, then profile/auth UI providers.
 * Kept in one file so the order of providers stays obvious.
 */
export function AppProviders() {
  return (
    /* reducedMotion="user" makes framer-motion honour the OS setting. src/index.css
       already kills CSS animation and transition durations under
       @media (prefers-reduced-motion: reduce), but framer-motion animates transforms
       in JS, so that rule never reaches it. Without this the app half-respected the
       setting: CSS stopped, JS kept moving. */
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={appQueryClient}>
        <ThemeProvider>
          <HelmetProvider>
            <I18nProvider>
              <DeviceProvider>
                <ThemedShell>
                  <UserProfileProvider>
                    <AuthProvider>
                      <ProfileSync>
                        <SoundProvider>
                          <ToastProvider>
                            <ConfirmDialogProvider>
                              <AlertDialogProvider>
                                <PromptDialogProvider>
                                  <RouteScopedCalendlyProvider>
                                    <UnsavedChangesProvider>
                                      <AppModeSwitch />
                                    </UnsavedChangesProvider>
                                  </RouteScopedCalendlyProvider>
                                </PromptDialogProvider>
                              </AlertDialogProvider>
                            </ConfirmDialogProvider>
                          </ToastProvider>
                        </SoundProvider>
                      </ProfileSync>
                    </AuthProvider>
                  </UserProfileProvider>
                </ThemedShell>
              </DeviceProvider>
            </I18nProvider>
          </HelmetProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
