import type { PipelineNodeData } from '../../data/architectureNodes';

type NodeState = 'dim' | 'active' | 'warning';

interface PipelineNodeProps {
  node: PipelineNodeData;
  state: NodeState;
  isExpanded: boolean;
  onClick: () => void;
  x: number;
  y: number;
}

const NODE_WIDTH = 100;
const NODE_HEIGHT = 60;

const stateStyles: Record<
  NodeState,
  { stroke: string; strokeOpacity: number; fill: string; text: string; subtext: string }
> = {
  dim: {
    stroke: 'var(--color-ink)',
    strokeOpacity: 0.3,
    fill: 'var(--color-canvas)',
    text: 'var(--color-ink)',
    subtext: 'var(--color-muted)',
  },
  // A stage the trace has reached: solid signal fill.
  active: {
    stroke: 'var(--color-accent)',
    strokeOpacity: 1,
    fill: 'var(--color-accent)',
    text: 'var(--color-on-accent)',
    subtext: 'var(--color-on-accent)',
  },
  // The stage that stopped the trace (guardrail): inverted, ink on canvas.
  warning: {
    stroke: 'var(--color-ink)',
    strokeOpacity: 1,
    fill: 'var(--color-ink)',
    text: 'var(--color-canvas)',
    subtext: 'var(--color-canvas)',
  },
};

export function PipelineNode({ node, state, isExpanded, onClick, x, y }: PipelineNodeProps) {
  const style = stateStyles[state];

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  }

  return (
    <g
      tabIndex={0}
      role="button"
      aria-expanded={isExpanded}
      // Both drawn lines, so the name holds all of the visible text (WCAG 2.5.3).
      aria-label={`${node.label} ${node.sublabel}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      // No inline `outline: none` — that would override the global
      // `[tabindex]:focus-visible` accent ring (index.css) and hide keyboard focus.
      style={{ cursor: 'pointer' }}
    >
      <rect
        x={x - NODE_WIDTH / 2}
        y={y - NODE_HEIGHT / 2}
        width={NODE_WIDTH}
        height={NODE_HEIGHT}
        stroke={style.stroke}
        strokeOpacity={style.strokeOpacity}
        strokeWidth={1}
        fill={style.fill}
      />
      {/* The space between the two lines makes the visible text "Label
          Sublabel", as the name is, not "LabelSublabel". */}
      <text
        x={x}
        y={y - 6}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={style.text}
        fontSize={12.5}
        fontFamily="var(--font-display)"
        fontWeight={700}
        style={{ fontStretch: '82%', textTransform: 'uppercase', letterSpacing: '-0.01em' }}
      >
        {node.label}
      </text>{' '}
      <text
        x={x}
        y={y + 14}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={style.subtext}
        fontSize={7.5}
        fontFamily="var(--font-mono)"
        fontWeight={500}
        style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}
      >
        {node.sublabel}
      </text>
    </g>
  );
}
