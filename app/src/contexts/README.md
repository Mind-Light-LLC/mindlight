# Context Providers

> React Context is the **only** state management layer. No Redux, no Zustand.

## Provider Hierarchy

Providers are nested in a specific order in `App.jsx`. Children can access any parent provider.

```
QueryClientProvider          ← React Query cache
  └─ ThemeProvider           ← Dark/light mode toggle
      └─ DeviceProvider      ← Viewport, touch, responsive flags
          └─ UserProfileProvider  ← Profile data + capabilities
              └─ AuthProvider     ← Session, user, MFA, OAuth
                  └─ ProfileSync  ← Bridges auth → profile fetching
                      └─ ToastProvider     ← Global toast notifications
                          └─ CalendlyProvider  ← Scheduling modal
                              └─ AppContent    ← Routes + UI
```

**Dashboard-only** (wraps each dashboard instance):

```
  └─ WorkspaceProvider    ← Permissions engine (tier × role × capabilities)
```

## Provider Quick Reference

| Context              | Hook             | What It Provides                                                                                         |
| -------------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| `AuthContext`        | `useAuth()`      | `user`, `signIn()`, `signUp()`, `signOut()`, `signInWithOtp()`, MFA methods, `userType`, `isAdmin`, etc. |
| `UserProfileContext` | `useProfile()`   | `profile`, `profileLoading`, `fetchProfile()`, `clearProfile()`                                          |
| `WorkspaceContext`   | `useWorkspace()` | `isDemoMode`, `planTier`, `permissions.*`, `tierLimits`, `isVerified`, `isFree`, `isPro`                 |
| `DeviceContext`      | `useDevice()`    | `isMobile`, `isTablet`, `isDesktop`, `viewport`, `capabilities`, `spacing`, `profile`                    |
| `ThemeContext`       | `useTheme()`     | `themeMode` ('dark' / 'light'), `themeSkin`, `setThemeMode()`, `setThemeSkin()`, `toggleThemeMode()`     |
| `CalendlyContext`    | `useCalendly()`  | `openCalendly()`, `closeCalendly()`, `isOpen`                                                            |

## Rules

1. **New components** should use `useAuth()` for auth + profile data (it merges both contexts).
2. **Performance-sensitive components** that only need profile data should use `useProfile()` directly (avoids re-renders on token refresh).
3. **Permission checks** inside the dashboard should ONLY use `useWorkspace()` — never check raw tier/role values.
4. **Never create a new Context** without discussing with the team first. Most state belongs in hooks or component-local state.
