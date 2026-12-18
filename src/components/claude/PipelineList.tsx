import type { PipelineEdgeData, PipelineNodeData } from '../../data/architectureNodes';

type NodeState = 'dim' | 'active' | 'warning';

interface PipelineListProps {
  nodes: PipelineNodeData[];
  edges: PipelineEdgeData[];
  nodeStates: Record<string, NodeState>;
  expandedNodeId: string | null;
  onNodeClick: (nodeId: string) => void;
}

const ROW_TONE: Record<NodeState, string> = {
  dim: 'bg-transparent text-ink',
  // A stage the trace has reached: solid signal fill.
  active: 'bg-accent text-on-accent',
  // The stage that stopped the trace (guardrail): inverted, ink on canvas.
  warning: 'bg-ink text-canvas',
};

/**
 * The pipeline on narrow screens: one full-width row per stage, with the time
 * taken to reach that stage in its own column. The stacked SVG boxes this
 * replaces put each latency label in the small gap between two boxes, where the
 * boxes covered it, and ran taller than a phone screen.
 */
export function PipelineList({ nodes, edges, nodeStates, expandedNodeId, onNodeClick }: PipelineListProps) {
  return (
    <ol className="border-t border-ink/20" aria-label="Alti chat pipeline stages">
      {nodes.map((node, index) => {
        const state = nodeStates[node.id] ?? 'dim';
        const latency = edges.find((edge) => edge.to === node.id)?.estimatedLatencyMs;
        const reached = state !== 'dim';

        return (
          <li key={node.id} className="border-b border-ink/20">
            <button
              type="button"
              onClick={() => onNodeClick(node.id)}
              aria-expanded={expandedNodeId === node.id}
              aria-label={node.label}
              data-state={state}
              className={`grid min-h-14 w-full touch-manipulation grid-cols-[2rem_1fr_auto] items-center gap-3 px-3 py-2.5 text-left transition-colors duration-300 ${ROW_TONE[state]}`}
            >
              <span aria-hidden="true" className={`label-mono ${reached ? '' : 'text-accent'}`}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0">
                <span className="type-display block text-[1.375rem] leading-none">{node.label}</span>
                <span className={`label-mono mt-1.5 block ${reached ? '' : 'text-muted'}`}>{node.sublabel}</span>
              </span>
              {/* Time to reach this stage from the one before; shown once the trace gets here. */}
              <span className={`label-mono tabular-nums ${reached ? '' : 'invisible'}`}>
                {latency ? `+${latency.replace(/^~/, '')}` : 'Start'}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
