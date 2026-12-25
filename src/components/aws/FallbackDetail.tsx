import { useRef, useEffect } from 'react';
import { gsap } from '../../utils/gsap';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { typography } from '../../utils/typography';
import { slugify } from '../../utils/slugify';
import type { ClusterData } from '../../data/infrastructureTopology';
import Icon from '../icons/Icon';

interface FallbackDetailProps {
  cluster: ClusterData | null;
  allClusters: ClusterData[];
  onClose: () => void;
}

export function FallbackDetail({ cluster, allClusters, onClose }: FallbackDetailProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { setContainerRef, handleKeyDown: handleFocusTrapKeyDown } = useFocusTrap(cluster !== null);

  // Height animation on mount
  useEffect(() => {
    if (cluster && panelRef.current) {
      gsap.from(panelRef.current, { height: 0, duration: 0.3, ease: 'power2.out' });
    }
  }, [cluster]);

  // Escape key handler
  useEffect(() => {
    if (!cluster) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [cluster, onClose]);

  if (!cluster) return null;

  const headingId = slugify(cluster.label) || cluster.id;
  const connectedClusterNames = cluster.connections
    .map((id) => allClusters.find((c) => c.id === id))
    .filter((c): c is ClusterData => c !== undefined)
    .map((c) => c.label);

  return (
    <div
      ref={(el) => {
        panelRef.current = el;
        // Wire the focus-trap container through the hook's callback-ref API
        // instead of mutating its returned ref directly — react-hooks/
        // immutability treats hook-returned refs as owned by the hook.
        setContainerRef(el);
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onKeyDown={handleFocusTrapKeyDown}
      className="mt-6 border border-ink/20 bg-surface"
      style={{ overflow: 'hidden' }}
    >
      {/* Header */}
      <div className="flex items-end justify-between gap-4 border-b border-ink/20 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="label-mono mb-2 text-accent">
            {cluster.services.length} service{cluster.services.length !== 1 ? 's' : ''}
          </p>
          <h3 id={headingId} className="type-display text-[clamp(1.75rem,4vw,3rem)] text-ink">
            {cluster.label}
          </h3>
        </div>
        <button
          onClick={onClose}
          className="flex size-11 shrink-0 items-center justify-center border border-ink/25 text-ink transition-colors hover:bg-accent hover:text-on-accent touch-manipulation"
          aria-label="Close detail panel"
        >
          <Icon name="close" style={{ fontSize: 20 }} />
        </button>
      </div>

      {/* Services: one hairline row each */}
      <ul className="list-none">
        {cluster.services.map((service, index) => (
          <li
            key={service.name}
            className="grid gap-x-6 gap-y-1 border-b border-ink/15 px-5 py-4 sm:px-6 md:grid-cols-[2rem_minmax(0,14rem)_minmax(0,1fr)]"
          >
            <span aria-hidden="true" className="label-mono hidden pt-1 text-accent md:block">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="min-w-0">
              <p style={typography.cardTitleSmall} className="text-ink">
                {service.name}
              </p>
              <p className="label-mono mt-1 text-accent">{service.type}</p>
              <p className="label-mono text-muted">{service.region}</p>
            </div>
            <p style={typography.smallText} className="text-muted max-md:mt-2">
              {service.description}
            </p>
          </li>
        ))}
      </ul>

      {/* Connections */}
      {connectedClusterNames.length > 0 && (
        <div className="px-5 py-4 sm:px-6">
          <p className="label-mono text-muted">
            Connected to:{' '}
            {connectedClusterNames.map((name, i) => (
              <span key={name}>
                <span className="text-accent">{name}</span>
                {i < connectedClusterNames.length - 1 ? ', ' : ''}
              </span>
            ))}
          </p>
        </div>
      )}
    </div>
  );
}
