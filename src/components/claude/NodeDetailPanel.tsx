import { useRef, useEffect, useCallback } from 'react';
import { gsap } from '../../utils/gsap';
import type { PipelineNodeData } from '../../data/architectureNodes';
import Icon from '../icons/Icon';

interface NodeDetailPanelProps {
  node: PipelineNodeData | null;
  onClose: () => void;
}

export function NodeDetailPanel({ node, onClose }: NodeDetailPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const isClosingRef = useRef(false);

  // Animate open on mount
  useEffect(() => {
    if (node && panelRef.current) {
      isClosingRef.current = false;
      gsap.from(panelRef.current, {
        height: 0,
        duration: 0.3,
        ease: 'power2.out',
      });
    }
  }, [node]);

  const handleClose = useCallback(() => {
    if (isClosingRef.current || !panelRef.current) {
      onClose();
      return;
    }
    isClosingRef.current = true;
    gsap.to(panelRef.current, {
      height: 0,
      duration: 0.2,
      onComplete: onClose,
    });
  }, [onClose]);

  // Escape key
  useEffect(() => {
    if (!node) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [node, handleClose]);

  if (!node) return null;

  const configEntries = Object.entries(node.config);

  return (
    <div ref={panelRef} className="mt-6 overflow-hidden border border-ink/20 bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 border-b border-ink/20 px-5 py-4 sm:px-6">
        <h3 className="type-display text-[clamp(1.5rem,3vw,2.25rem)] text-ink">{node.service}</h3>
        <button
          onClick={handleClose}
          className="flex size-11 shrink-0 items-center justify-center border border-ink/25 text-ink transition-colors hover:bg-accent hover:text-on-accent touch-manipulation"
          aria-label="Close detail panel"
        >
          <Icon name="close" className="text-xl" />
        </button>
      </div>

      <div className="grid gap-8 px-5 py-6 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          {/* Description */}
          <p className="text-base leading-relaxed text-muted">{node.description}</p>
          {/* Reasoning */}
          <p className="mt-5 font-serif text-xl italic leading-snug text-ink">{node.reasoning}</p>
        </div>

        {/* Config grid */}
        {configEntries.length > 0 && (
          <dl className="grid grid-cols-1 gap-x-8 border-t border-ink/15 sm:grid-cols-2 lg:col-span-6">
            {configEntries.map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 border-b border-ink/15 py-3">
                <dt className="label-mono text-accent">{key}</dt>
                <dd className="text-sm text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
