import { pipelineEdges, pipelineNodes } from '../../data/architectureNodes';
import { typography } from '../../utils/typography';
import { DiagramAsText } from '../diagram/DiagramAsText';

/**
 * The Alti chat pipeline as text: every stage in order, with its service, what
 * it does, why it is built that way, its configuration and the time to the
 * next stage, from the same data as the diagram above it
 * (src/data/architectureNodes.ts).
 */
export function PipelineText() {
  return (
    <DiagramAsText summary="Read the pipeline as text" className="mt-6">
      <ol className="list-none">
        {pipelineNodes.map((node, index) => {
          const next = pipelineEdges.find((edge) => edge.from === node.id);
          const nextNode = next && pipelineNodes.find((candidate) => candidate.id === next.to);
          return (
            <li key={node.id} className="border-t border-ink/15 py-5 first:border-t-0 md:grid md:grid-cols-12 md:gap-8">
              <p className="md:col-span-3">
                <span className="label-mono block text-accent">Stage {String(index + 1).padStart(2, '0')}</span>
                <span className="type-display mt-2 block text-2xl leading-none text-ink">
                  {`${node.label} ${node.sublabel}`}
                </span>
                <span className="label-mono mt-2 block text-muted">{node.service}</span>
              </p>
              <div className="mt-4 space-y-3 md:col-span-9 md:mt-0" style={typography.smallText}>
                <p className="text-ink">{node.description}</p>
                <p className="text-muted">{node.reasoning}</p>
                <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                  {Object.entries(node.config).map(([key, value]) => (
                    <div key={key} className="contents">
                      <dt className="label-mono text-muted">{key}</dt>
                      <dd className="text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                {nextNode && (
                  <p className="label-mono text-muted">
                    {`Next: ${nextNode.label} ${nextNode.sublabel}, ${next.estimatedLatencyMs}`}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </DiagramAsText>
  );
}
