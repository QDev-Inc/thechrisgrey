import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import AgentNote from './AgentNote';

const noteText = (openAccess: boolean) => {
  const { container } = render(
    <MemoryRouter>
      <AgentNote openAccess={openAccess} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: '/claude' })).toHaveAttribute('href', '/claude#mcp');
  expect(screen.getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
  return container.textContent;
};

describe('AgentNote', () => {
  it('sends agents for a session while the server needs one', () => {
    expect(noteText(false)).toBe(
      'For AI agents: SMEE also answers over MCP as the ask_alti tool, with a session from /claude. The guide to this site is /llms.txt.',
    );
  });

  it('says no token is needed once the server takes anonymous calls', () => {
    expect(noteText(true)).toBe(
      'For AI agents: SMEE also answers over MCP as the ask_smee tool, with no token needed. Setup is on /claude. The guide to this site is /llms.txt.',
    );
  });
});
