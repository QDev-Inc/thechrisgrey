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

describe('PipelineList', () => {
  it('renders one button per stage, in order', () => {
    renderList();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(
      pipelineNodes.map((n) => n.label),
    );
  });

  it('gives each latency its own cell in the row of the stage it leads to', () => {
    renderList(states({ [pipelineNodes[2].id]: 'active' }));
    const edge = pipelineEdges.find((e) => e.to === pipelineNodes[2].id)!;
    const row = screen.getByRole('button', { name: pipelineNodes[2].label });
    expect(row).toHaveTextContent(`+${edge.estimatedLatencyMs.replace('~', '')}`);
  });

  it('hides the latency of stages the trace has not reached', () => {
    renderList();
    const row = screen.getByRole('button', { name: pipelineNodes[2].label });
    expect(row.querySelector('.invisible')).not.toBeNull();
  });

  it('marks reached and stopping stages', () => {
    renderList(states({ [pipelineNodes[0].id]: 'active', [pipelineNodes[3].id]: 'warning' }));
    expect(screen.getByRole('button', { name: pipelineNodes[0].label })).toHaveAttribute('data-state', 'active');
    expect(screen.getByRole('button', { name: pipelineNodes[3].label })).toHaveAttribute('data-state', 'warning');
    expect(screen.getByRole('button', { name: pipelineNodes[1].label })).toHaveAttribute('data-state', 'dim');
  });

  it('reports clicks and the expanded stage', async () => {
    const onNodeClick = vi.fn();
    renderList(states(), onNodeClick, pipelineNodes[1].id);
    expect(screen.getByRole('button', { name: pipelineNodes[1].label })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: pipelineNodes[4].label }));
    expect(onNodeClick).toHaveBeenCalledWith(pipelineNodes[4].id);
  });
});
