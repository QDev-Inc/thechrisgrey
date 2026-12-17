import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { pipelineNodes, pipelineEdges } from '../architectureNodes';

const HERE = dirname(fileURLToPath(import.meta.url));

describe('architectureNodes', () => {
  it('has exactly 7 pipeline nodes', () => {
    expect(pipelineNodes).toHaveLength(7);
  });

  it('has exactly 6 pipeline edges', () => {
    expect(pipelineEdges).toHaveLength(6);
  });

  it('every edge references valid node IDs', () => {
    const nodeIds = new Set(pipelineNodes.map((n) => n.id));

    for (const edge of pipelineEdges) {
      expect(nodeIds.has(edge.from)).toBe(true);
      expect(nodeIds.has(edge.to)).toBe(true);
    }
  });

  it('every node has non-empty config (at least 1 key)', () => {
    for (const node of pipelineNodes) {
      expect(Object.keys(node.config).length).toBeGreaterThanOrEqual(1);
    }
  });

  it('every node has non-empty reasoning', () => {
    for (const node of pipelineNodes) {
      expect(node.reasoning.length).toBeGreaterThan(0);
    }
  });

  it('does not print a guardrail ID or version, which the deployed stack supplies', () => {
    // The live guardrail ID and version come from the foundation stack at deploy
    // time. The defaults in the Lambda source belong to a retired account, so
    // printing either here would state something the site cannot back up.
    const guardrailNode = pipelineNodes.find((n) => n.id === 'guardrail-check');
    expect(guardrailNode).toBeDefined();
    expect(Object.keys(guardrailNode!.config)).not.toContain('Guardrail ID');
    expect(Object.keys(guardrailNode!.config)).not.toContain('Version');
  });

  it('names the model that answers today and the one the pipeline was built for', () => {
    const lambdaSource = readFileSync(resolve(HERE, '../../../lambda/shared/inference.mjs'), 'utf8');
    expect(lambdaSource).toContain('mistral-small-3.1');
    const modelNode = pipelineNodes.find((n) => n.id === 'model-inference');
    expect(modelNode!.config['Current Model']).toBe('Mistral Small 3.1');
    expect(modelNode!.config['Designed For']).toContain('Claude Haiku 4.5');
  });
});
