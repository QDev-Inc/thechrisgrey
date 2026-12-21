import { clusters } from '../../data/infrastructureTopology';
import { typography } from '../../utils/typography';
import { DiagramAsText } from '../diagram/DiagramAsText';

const labelOf = (id: string) => clusters.find((cluster) => cluster.id === id)?.label ?? id;

/**
 * The infrastructure topology as text: every cluster, what it connects to, and
 * each of its services with its type, region and description, from the same
 * data as the diagram above it (src/data/infrastructureTopology.ts).
 */
export function TopologyText() {
  return (
    <DiagramAsText summary="Read the topology as text">
      <dl>
        {clusters.map((cluster) => (
          <div
            key={cluster.id}
            className="border-t border-ink/15 py-5 first:border-t-0 md:grid md:grid-cols-12 md:gap-8"
          >
            <dt className="md:col-span-3">
              <span className="type-display block text-2xl leading-none text-ink">{cluster.label}</span>
              <span className="label-mono mt-2 block text-muted">
                Connects to {cluster.connections.map(labelOf).join(', ')}
              </span>
            </dt>
            <dd className="mt-4 md:col-span-9 md:mt-0">
              <ul className="list-none space-y-3">
                {cluster.services.map((service) => (
                  <li key={service.name} style={typography.smallText} className="text-muted">
                    <span className="font-semibold text-ink">{service.name}</span>
                    {` (${service.type}, ${service.region}): ${service.description}`}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </DiagramAsText>
  );
}
