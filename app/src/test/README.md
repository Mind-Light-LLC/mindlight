# Test Infrastructure

This directory contains **test setup and shared fixtures**.

```
src/test/
  ├── setup.js       ← Test environment setup (runs before all tests)
  └── fixtures.jsx   ← Shared test fixtures, mock providers, render helpers

src/__tests__/
  ├── claim-flow.test.js          ← Integration: full claim flow
  ├── dashboard-redirect.test.js  ← Integration: auth → dashboard routing
  └── signout-cleanup.test.js     ← Integration: logout clears all state
```

## Where Tests Live

| Test Type             | Location                | Naming                 |
| --------------------- | ----------------------- | ---------------------- |
| **Unit tests**        | Next to the source file | `MyComponent.test.jsx` |
| **Hook tests**        | Next to the hook        | `useMyHook.test.jsx`   |
| **Domain/API tests**  | `src/api/domains/`      | `dashboard.test.js`    |
| **Integration tests** | `src/__tests__/`        | `feature-name.test.js` |

## Running Tests

```bash
npm run test                 # Run all tests
npm run test -- --watch      # Watch mode
npm run test -- MyComponent  # Run tests matching name
```
