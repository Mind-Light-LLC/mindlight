import { AppProviders } from '@/app/AppProviders';

/**
 * Vite entry mounts this component from `src/main.tsx`.
 * Composition (routing, shell, events) lives under `src/app/`.
 */
export default function App() {
  return <AppProviders />;
}
