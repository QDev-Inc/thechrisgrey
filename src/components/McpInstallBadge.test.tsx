import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MCP_ENDPOINT } from '../data/mcpEndpoint';
const endpoint = import.meta.env.VITE_MCP_ENDPOINT || MCP_ENDPOINT;
import { McpInstallBadge } from './McpInstallBadge';
import { axeViolations } from '../test/axe';
import { getSessionToken } from '../utils/sessionToken';
import { VerificationError } from '../utils/turnstile';
import { MCP_TOOLS } from '../data/mcpTools';
vi.mock('../utils/sessionToken', () => ({ getSessionToken: vi.fn(async () => 'scoped-mcp-token') }));

describe('McpInstallBadge', () => {
  const writeTextMock = vi.fn();

  beforeEach(() => {
    writeTextMock.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is the #mcp section that /chat points agents to', () => {
    const { container } = render(<McpInstallBadge />);
    expect(container.querySelector('section#mcp')).toHaveAttribute('aria-labelledby', 'mcp-install-heading');
  });

  it('renders the MCP server URL', () => {
    render(<McpInstallBadge />);
    expect(screen.getByText(endpoint)).toBeInTheDocument();
  });

  it('renders the Claude Desktop config snippet', () => {
    const { container } = render(<McpInstallBadge />);
    const snippet = container.querySelector('pre')!;
    expect(snippet.textContent).toContain('"mcpServers"');
    expect(snippet.textContent).toContain('mcp-remote');
    expect(snippet.textContent).toContain(endpoint);
  });

  it('lets the keyboard scroll the snippet when its lines overflow', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => 900);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 320);
    const { container } = render(<McpInstallBadge />);

    const region = screen.getByRole('region', { name: 'Claude Desktop configuration snippet' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toContainElement(container.querySelector('pre'));
    expect(await axeViolations(container)).toEqual([]);
  });

  it('lists every tool the deployed server has', () => {
    render(<McpInstallBadge />);
    for (const tool of MCP_TOOLS) expect(screen.getByText(tool.name)).toBeInTheDocument();
  });

  it('needs a session, and says so, while the server takes no anonymous calls', () => {
    const { container } = render(<McpInstallBadge openAccess={false} />);
    expect(screen.getByText('ask_alti')).toBeInTheDocument();
    expect(screen.getByText(/rate-limited to 60 requests per hour per IP/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy config' })).not.toBeInTheDocument();
    expect(container.querySelector('pre')!.textContent).toContain('Authorization:Bearer GENERATE_A_SESSION_BELOW');
  });

  it('offers a configuration without a session once the server is open, and with one on request', async () => {
    const { container } = render(<McpInstallBadge openAccess />);
    const snippet = () => container.querySelector('pre')!.textContent!;
    expect(screen.getByText('ask_smee')).toBeInTheDocument();
    expect(screen.getByText('send_contact_message')).toBeInTheDocument();
    expect(screen.getByText(/No sign-in is needed/)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/URL-only connectors|Verified sessions, rate-limited/);
    expect(screen.getByRole('button', { name: 'Copy config' })).toBeInTheDocument();
    expect(JSON.parse(snippet()).mcpServers.smee.args).toEqual(['mcp-remote', endpoint]);

    fireEvent.click(screen.getByRole('button', { name: 'Generate session config' }));
    await waitFor(() => expect(snippet()).toContain('Authorization:Bearer scoped-mcp-token'));
    expect(JSON.parse(snippet()).mcpServers.smee.args).toHaveLength(4);
  });

  it('copies the server URL to the clipboard when the URL copy button is clicked', async () => {
    writeTextMock.mockResolvedValueOnce(undefined);

    render(<McpInstallBadge />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });
    expect(writeTextMock).toHaveBeenCalledWith(endpoint);
  });

  it('copies the Claude Desktop config snippet when the config copy button is clicked', async () => {
    writeTextMock.mockResolvedValueOnce(undefined);

    render(<McpInstallBadge />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate session config' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy config' }));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    const copiedValue = writeTextMock.mock.calls[0][0] as string;
    expect(copiedValue).toContain('"mcpServers"');
    expect(copiedValue).toContain('"mcp-remote"');
    expect(copiedValue).toContain('Authorization:Bearer scoped-mcp-token');
    expect(copiedValue).toContain(endpoint);
  });

  it('returns to the idle label after the copied state expires', async () => {
    writeTextMock.mockResolvedValueOnce(undefined);
    vi.useFakeTimers({ shouldAdvanceTime: true });

    render(<McpInstallBadge />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copy URL' })).toBeInTheDocument();
    });
  });

  it('shows a failure state when the clipboard write rejects', async () => {
    writeTextMock.mockRejectedValueOnce(new Error('denied'));

    render(<McpInstallBadge />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
    });
  });

  it('says the browser could not be verified, with the email and /llms.txt, when Turnstile fails', async () => {
    vi.mocked(getSessionToken).mockRejectedValueOnce(new VerificationError('timeout', 'turnstile token timeout'));

    const { container } = render(<McpInstallBadge openAccess={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate session config' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not verify this browser, so no session configuration was generated.');
    expect(alert.querySelector('[data-error="verification"]')).not.toBeNull();
    expect(within(alert).getByRole('link', { name: 'contact@thechrisgrey.com' })).toHaveAttribute(
      'href',
      'mailto:contact@thechrisgrey.com',
    );
    expect(within(alert).getByRole('link', { name: '/llms.txt' })).toHaveAttribute('href', '/llms.txt');
    // The button is usable again for another try.
    expect(screen.getByRole('button', { name: 'Generate session config' })).toBeEnabled();
    expect(container.querySelector('pre')!.textContent).toContain('GENERATE_A_SESSION_BELOW');
  });

  it('reports an unavailable issuer as such, not as a failed verification', async () => {
    vi.mocked(getSessionToken).mockResolvedValueOnce('');

    render(<McpInstallBadge />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate session config' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The session service is unavailable right now. Please try again.');
    expect(alert.querySelector('[data-error="verification"]')).toBeNull();
  });
});
