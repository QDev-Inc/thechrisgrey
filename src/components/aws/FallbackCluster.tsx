import type { ClusterData } from '../../data/infrastructureTopology';

interface FallbackClusterProps {
  cluster: ClusterData;
  isExpanded: boolean;
  onClick: () => void;
  cx: number;
  cy: number;
}

export function FallbackCluster({ cluster, isExpanded, onClick, cx, cy }: FallbackClusterProps) {
  const radius = cluster.size * 40;
  const serviceCount = cluster.services.length;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <>
      <g
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        // The name starts with the visible label, so voice control finds the
        // cluster by what it shows (WCAG 2.5.3), and speaks the count.
        aria-label={`${cluster.label} cluster, ${serviceCount} services`}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        style={{ cursor: 'pointer' }}
      >
        {/* Cluster circle */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill={isExpanded ? 'var(--color-accent)' : 'var(--color-canvas)'}
          stroke="var(--color-accent)"
          strokeWidth={1.5}
        />

        {/* Label beneath the node, large enough to read at phone width */}
        <text
          x={cx}
          y={cy + radius + 16}
          textAnchor="middle"
          dominantBaseline="central"
          fill={isExpanded ? 'var(--color-accent)' : 'var(--color-ink)'}
          fontSize={14}
          fontFamily="var(--font-mono)"
          fontWeight={500}
          letterSpacing="0.06em"
          style={{ textTransform: 'uppercase' }}
        >
          {cluster.label}
        </text>
      </g>

      {/* Service count, drawn over the node but outside the button: the
          button's visible text is then its label alone, which its name
          contains (the count is spoken there, not as "zero four"). Clicks
          pass through it to the circle. */}
      <text
        aria-hidden="true"
        pointerEvents="none"
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fill={isExpanded ? 'var(--color-on-accent)' : 'var(--color-ink)'}
        fontSize={15}
        fontFamily="var(--font-mono)"
        fontWeight={500}
      >
        {String(serviceCount).padStart(2, '0')}
      </text>
    </>
  );
}
