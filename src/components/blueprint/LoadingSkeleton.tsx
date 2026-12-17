import { typography } from '../../utils/typography';

const MESSAGES = [
  'Sketching the data flow…',
  'Picking services that fit the budget…',
  'Drafting the IaC scaffold…',
  'Scoping IAM policies…',
  'Shaping Claude artifacts…',
  'Checking the diagram…',
];

interface LoadingSkeletonProps {
  message?: string;
}

export function LoadingSkeleton({ message }: LoadingSkeletonProps) {
  return (
    <div role="status" aria-live="polite" aria-label="Generating blueprint" className="space-y-6">
      <div className="flex items-center gap-3 text-muted" style={typography.bodyText}>
        <span
          className="size-5 animate-spin rounded-full border-2 border-accent/30 border-t-accent"
          aria-hidden="true"
        />
        <span>{message ?? 'Designing your architecture…'}</span>
      </div>

      <ul className="label-mono list-none border-t border-ink/15 text-muted">
        {MESSAGES.map((msg) => (
          <li key={msg} className="flex items-center gap-3 border-b border-ink/15 py-2.5">
            <span className="text-accent" aria-hidden="true">
              +
            </span>
            <span>{msg}</span>
          </li>
        ))}
      </ul>

      <div className="space-y-3">
        <div className="h-24 animate-pulse bg-surface" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="h-32 animate-pulse bg-surface" />
          <div className="h-32 animate-pulse bg-surface" />
        </div>
        <div className="h-48 animate-pulse bg-surface" />
      </div>
    </div>
  );
}

export default LoadingSkeleton;
