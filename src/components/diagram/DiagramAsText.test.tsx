import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { DiagramAsText } from './DiagramAsText';
import { TopologyText } from '../aws/TopologyText';
import { PipelineText } from '../claude/PipelineText';
import { clusters } from '../../data/infrastructureTopology';
import { pipelineNodes } from '../../data/architectureNodes';
import { axeViolations } from '../../test/axe';

/** The text a reader gets, entities decoded, React's text separators dropped. */
const textOf = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box.textContent ?? '';
};

describe('TopologyText', () => {
  it('server-renders every cluster and every service description, closed', () => {
    const html = renderToString(<TopologyText />);
    const text = textOf(html);

    expect(html).toMatch(/^<details data-diagram-text="true"(?![^>]*\sopen)/);
    for (const cluster of clusters) {
      expect(text).toContain(cluster.label);
      for (const service of cluster.services) {
        expect(text).toContain(service.name);
        expect(text).toContain(`(${service.type}, ${service.region}): ${service.description}`);
      }
    }
  });

  it('names what each cluster connects to', () => {
    render(<TopologyText />);
    expect(screen.getByText('Connects to AI / ML, Data, Auth, Observability')).toBeInTheDocument();
  });

  it('opens from one named toggle, adds no headings and has no axe violations', async () => {
    const { container } = render(<TopologyText />);
    expect(container.querySelector('summary')).toHaveTextContent('Read the topology as text');
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('PipelineText', () => {
  it('server-renders every stage in order with its service, description, reasoning and configuration', () => {
    const text = textOf(renderToString(<PipelineText />));
    let from = 0;
    for (const node of pipelineNodes) {
      const at = text.indexOf(node.description, from);
      expect(at, `${node.id} description, in order`).toBeGreaterThan(-1);
      from = at;
      expect(text).toContain(node.service);
      expect(text).toContain(node.reasoning);
      for (const [key, value] of Object.entries(node.config)) {
        expect(text).toContain(key);
        expect(text).toContain(value);
      }
    }
  });

  it('gives the time to each next stage', () => {
    render(<PipelineText />);
    expect(screen.getByText('Next: Session Token, ~1ms')).toBeInTheDocument();
  });

  it('adds no headings and has no axe violations', async () => {
    const { container } = render(<PipelineText />);
    expect(container.querySelector('summary')).toHaveTextContent('Read the pipeline as text');
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('DiagramAsText on paper', () => {
  // src/print.css shows a closed one's content and hides its toggle by these:
  // [data-diagram-text]::details-content and [data-diagram-text] > summary.
  it('carries the print hook on the <details>, with the toggle as its own child', () => {
    const { container } = render(
      <DiagramAsText summary="Read it as text">
        <p>Every part</p>
      </DiagramAsText>,
    );
    const details = container.querySelector('details[data-diagram-text]');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
    expect(details?.querySelector(':scope > summary')).toHaveTextContent('Read it as text');
    expect(details?.querySelector(':scope > :not(summary)')).toHaveTextContent('Every part');
    expect(details?.querySelector('[data-print]')).toBeNull();
  });
});
