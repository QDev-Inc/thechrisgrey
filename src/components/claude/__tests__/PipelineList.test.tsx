import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PipelineList } from '../PipelineList';
import { pipelineNodes, pipelineEdges } from '../../../data/architectureNodes';

type NodeState = 'dim' | 'active' | 'warning';
const states = (overrides: Record<string, NodeState> = {}) =>
  Object.fromEntries(pipelineNodes.map((n) => [n.id, overrides[n.id] ?? ('dim' as NodeState)]));

const renderList = (nodeStates = states(), onNodeClick = vi.fn(), expandedNodeId: string | null = null) =>
  render(
    <PipelineList
      nodes={pipelineNodes}
      edges={pipelineEdges}
      nodeStates={nodeStates}
      expandedNodeId={expandedNodeId}
      onNodeClick={onNodeClick}
    />,
  );

const named = (i: number) => new RegExp(`^${pipelineNodes[i].label} `);

describe('PipelineList', () => {
  it('renders one button per stage, in order, named by all the text it shows', () => {
    renderList();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(pipelineNodes.length);
    pipelineNodes.forEach((node, i) => {
      expect(buttons[i]).toHaveAccessibleName(new RegExp(`^${node.label} ${node.sublabel}\\b`));
    });
  });

  it('gives each latency its own cell in the row of the stage it leads to', () => {
    renderList(states({ [pipelineNodes[2].id]: 'active' }));
    const edge = pipelineEdges.find((e) => e.to === pipelineNodes[2].id)!;
    const row = screen.getByRole('button', { name: named(2) });
    expect(row).toHaveTextContent(`+${edge.estimatedLatencyMs.replace('~', '')}`);
  });

  it('hides the latency of stages the trace has not reached', () => {
    renderList();
    const row = screen.getByRole('button', { name: named(2) });
    expect(row.querySelector('.invisible')).not.toBeNull();
  });

  it('marks reached and stopping stages', () => {
    renderList(states({ [pipelineNodes[0].id]: 'active', [pipelineNodes[3].id]: 'warning' }));
    expect(screen.getByRole('button', { name: named(0) })).toHaveAttribute('data-state', 'active');
    expect(screen.getByRole('button', { name: named(3) })).toHaveAttribute('data-state', 'warning');
    expect(screen.getByRole('button', { name: named(1) })).toHaveAttribute('data-state', 'dim');
  });

  it('reports clicks and the expanded stage', async () => {
    const onNodeClick = vi.fn();
    renderList(states(), onNodeClick, pipelineNodes[1].id);
    expect(screen.getByRole('button', { name: named(1) })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: named(4) }));
    expect(onNodeClick).toHaveBeenCalledWith(pipelineNodes[4].id);
  });
});
