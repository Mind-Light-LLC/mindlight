import { X } from 'lucide-react';
import NonprofitSkeleton from './NonprofitSkeleton';
import Modal from '@components/ui/Modal';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { resolvePreviewModel } from '../previewProfile/previewProfileModel';
import { useDiscoveryProfile } from './hooks/useDiscoveryProfile';

export interface DiscoveryProfileSheetProps {
  routeId: string | null;
  onClose: () => void;
}

/**
 * Lightweight nonprofit profile sheet stub for the Discovery Map.
 */
export function DiscoveryProfileSheet({ routeId, onClose }: DiscoveryProfileSheetProps) {
  const { nonprofit, isLoading, isError } = useDiscoveryProfile(routeId);

  if (!routeId) return null;

  const model = nonprofit ? resolvePreviewModel(nonprofit as Record<string, unknown>) : null;
  const websiteHref = model ? safeExternalHref(model.websiteUrl) : undefined;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="wide"
      variant="giving"
      aria-label={nonprofit?.name ? `${nonprofit.name} profile` : 'Nonprofit profile'}
    >
      <div style={{ position: 'relative', padding: '1.75rem', color: '#f5efe0' }}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1rem',
            display: 'grid',
            placeItems: 'center',
            width: '2rem',
            height: '2rem',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            borderRadius: '999px',
            background: 'rgba(0, 0, 0, 0.45)',
            color: '#f5efe0',
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>

        {isLoading ? (
          <div data-testid="discovery-profile-loading">
            <NonprofitSkeleton />
          </div>
        ) : isError || !model ? (
          <p style={{ margin: 0, textAlign: 'center', padding: '2rem 0' }}>
            We couldn&apos;t load this organization profile.
          </p>
        ) : (
          <div style={{ maxWidth: '42rem' }}>
            {model.kicker ? (
              <p
                style={{
                  margin: '0 0 0.5rem',
                  fontSize: '0.78rem',
                  color: 'rgba(245, 239, 224, 0.72)',
                }}
              >
                {model.kicker}
              </p>
            ) : null}
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.5rem' }}>{model.name}</h2>
            {model.purpose.text ? (
              <p
                style={{ margin: '0 0 1rem', lineHeight: 1.6, color: 'rgba(245, 239, 224, 0.86)' }}
              >
                {model.purpose.text}
              </p>
            ) : null}
            {websiteHref ? (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#D4AF37', fontWeight: 600 }}
              >
                Visit website
              </a>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}
