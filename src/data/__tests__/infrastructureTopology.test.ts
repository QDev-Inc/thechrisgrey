import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { clusters } from '../infrastructureTopology';

const HERE = dirname(fileURLToPath(import.meta.url));
const services = clusters.flatMap((cluster) => cluster.services);

describe('infrastructureTopology', () => {
  it('has exactly 6 clusters', () => {
    expect(clusters).toHaveLength(6);
  });

  it('all connections reference valid cluster IDs', () => {
    const clusterIds = new Set(clusters.map((c) => c.id));

    for (const cluster of clusters) {
      for (const connectionId of cluster.connections) {
        expect(clusterIds.has(connectionId)).toBe(true);
      }
    }
  });

  it('every cluster has at least 1 service', () => {
    for (const cluster of clusters) {
      expect(cluster.services.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('cluster positions are unique (no two clusters at same x,y,z)', () => {
    const positionKeys = clusters.map((c) => `${c.position[0]},${c.position[1]},${c.position[2]}`);
    const uniqueKeys = new Set(positionKeys);
    expect(uniqueKeys.size).toBe(clusters.length);
  });

  it('hosts the site on Cloudflare Pages, where it moved from AWS Amplify on 2026-11-29', () => {
    // .github/workflows/deploy-pages.yml deploys every commit to Cloudflare Pages.
    const workflow = readFileSync(resolve(HERE, '../../../.github/workflows/deploy-pages.yml'), 'utf8');
    expect(workflow).toContain('pages deploy dist');
    const hosting = services.filter((service) => service.type === 'Hosting & CI/CD');
    expect(hosting.map((service) => service.name)).toEqual(['Cloudflare Pages']);
    for (const service of services) {
      expect(`${service.name} ${service.description}`).not.toMatch(/Amplify|CloudFront/);
    }
  });

  it('names the model the chat Lambda calls today', () => {
    const lambdaSource = readFileSync(resolve(HERE, '../../../lambda/shared/inference.mjs'), 'utf8');
    expect(lambdaSource).toContain('mistral-small-3.1');
    const model = services.find((service) => service.type === 'Foundation Model');
    expect(model?.name).toBe('Mistral Small 3.1');
  });

  it('gives every service a description, which the text version under the diagram prints', () => {
    for (const service of services) expect(service.description.length).toBeGreaterThan(20);
  });
});
