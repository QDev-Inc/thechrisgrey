import { useState } from 'react';
import { typography } from '../utils/typography';
import Icon from './icons/Icon';
import { getSessionToken } from '../utils/sessionToken';
import { isVerificationError } from '../utils/turnstile';
import VerificationFailedMessage from './VerificationFailedMessage';
import { VERIFICATION_OUTCOMES } from '../utils/verificationFallback';
import { PAGE_CONTAINER } from './page/pageContainer';
import { useScrollableRegion } from '../hooks/useScrollableRegion';
import { MCP_ENDPOINT as LIVE_MCP_ENDPOINT } from '../data/mcpEndpoint';

const MCP_ENDPOINT = import.meta.env.VITE_MCP_ENDPOINT || LIVE_MCP_ENDPOINT;

const makeConfig = (token: string) => `{
  "mcpServers": {
    "alti": {
      "command": "npx",
      "args": ["mcp-remote", "${MCP_ENDPOINT}", "--header", "Authorization:Bearer ${token}"]
    }
  }
}`;

const TOOLS = [
  {
    name: 'search_blog',
    description: "Search Christian's blog by keyword. Returns up to 5 matches with URLs.",
  },
  {
    name: 'get_blog_post',
    description: 'Retrieve the full text of a blog post by slug.',
  },
  {
    name: 'ask_alti',
    description: "Ask Alti a single question about Christian's work, podcast, or writing.",
  },
];

type CopyState = 'idle' | 'copied' | 'error';

interface CopyButtonProps {
  value: string;
  label: string;
}

function CopyButton({ value, label }: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
      window.setTimeout(() => setState('idle'), 1800);
    } catch {
      setState('error');
      window.setTimeout(() => setState('idle'), 1800);
    }
  };

  const icon = state === 'copied' ? 'check' : state === 'error' ? 'error_outline' : 'content_copy';
  const buttonLabel = state === 'copied' ? 'Copied' : state === 'error' ? 'Copy failed' : label;

  return (
    <button
      type="button"
      data-print="hide"
      onClick={handleCopy}
      className="label-mono inline-flex min-h-11 shrink-0 items-center gap-2 border border-ink/30 px-4 text-ink transition-colors hover:border-accent hover:bg-accent hover:text-on-accent active:scale-[0.98] touch-manipulation"
      aria-label={buttonLabel}
    >
      <Icon name={icon} className="text-base leading-none" aria-hidden="true" />
      <span>{buttonLabel}</span>
    </button>
  );
}

export function McpInstallBadge() {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  // 'verification': Turnstile could not verify this browser, so the alert says
  // what to do instead; 'unavailable': the session issuer gave no token.
  const [error, setError] = useState<'' | 'verification' | 'unavailable'>('');
  const generateConfig = async () => {
    setBusy(true);
    setError('');
    let issued: string;
    try {
      issued = await getSessionToken('mcp');
    } catch (err) {
      setError(isVerificationError(err) ? 'verification' : 'unavailable');
      return;
    } finally {
      setBusy(false);
    }
    if (!issued) {
      setError('unavailable');
      return;
    }
    setToken(issued);
  };
  const config = makeConfig(token || 'GENERATE_A_SESSION_BELOW');
  // The config's long lines scroll sideways on narrow screens; while they do,
  // the snippet is a named, focusable region the keyboard can scroll.
  const { ref: snippetRef, regionProps: snippetRegionProps } = useScrollableRegion<HTMLDivElement>(
    'Claude Desktop configuration snippet',
    config,
  );
  return (
    <section id="mcp" className="band-inverse py-14 md:py-24" aria-labelledby="mcp-install-heading">
      <div className={`${PAGE_CONTAINER} grid gap-10 lg:grid-cols-12 lg:gap-14`}>
        <div className="min-w-0 lg:col-span-5">
          <p className="label-mono mb-5 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Model Context Protocol
          </p>
          <h2
            id="mcp-install-heading"
            className="type-display text-balance text-display-md text-ink"
            style={{ lineHeight: 0.9 }}
          >
            Use Alti in Your AI Client
          </h2>
          <p className="mt-6 max-w-[34em] text-muted" style={typography.bodyText}>
            Connect Alti to a client that supports MCP bearer headers. Verify your session below, then copy the
            configuration to search the blog and ask about Christian’s work.
          </p>

          <div className="mt-10">
            <p className="label-mono mb-3 text-muted">Exposed tools</p>
            <ul className="list-none border-t border-ink/20">
              {TOOLS.map((tool, index) => (
                <li
                  key={tool.name}
                  className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-ink/20 py-4"
                >
                  <span aria-hidden="true" className="label-mono pt-0.5 text-accent">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[0.9375rem] font-semibold text-ink">{tool.name}</p>
                    <p className="mt-1 text-muted" style={typography.smallText}>
                      {tool.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="label-mono mt-4 text-muted">
              Verified sessions, rate-limited to 60 requests per hour per IP.
            </p>
          </div>
        </div>

        {/* The configuration itself, as a terminal panel that is black on either theme. */}
        <div className="relative min-w-0 lg:col-span-7">
          <div
            aria-hidden="true"
            className="absolute -right-3 -top-3 size-20 bg-accent md:-right-4 md:-top-4 md:size-28"
          />
          <div className="band-ink relative">
            <div className="flex flex-col gap-4 border-b border-ink/20 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <div className="min-w-0">
                <p className="label-mono mb-1.5 text-muted">Server URL</p>
                <code className="break-all font-mono text-sm text-accent sm:text-base">{MCP_ENDPOINT}</code>
              </div>
              <CopyButton value={MCP_ENDPOINT} label="Copy URL" />
            </div>

            <div className="px-5 py-5 sm:px-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <p className="label-mono text-muted">Claude Desktop config</p>
                {token ? (
                  <CopyButton value={config} label="Copy config" />
                ) : (
                  <button
                    type="button"
                    data-print="hide"
                    disabled={busy}
                    onClick={() => void generateConfig()}
                    className="label-mono inline-flex min-h-11 items-center border border-accent bg-accent px-4 text-on-accent transition-colors hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                  >
                    {busy ? 'Verifying…' : 'Generate session config'}
                  </button>
                )}
              </div>
              <div
                ref={snippetRef}
                {...snippetRegionProps}
                className="ph-no-capture overflow-x-auto border border-ink/15 bg-surface"
              >
                <pre className="w-max min-w-full p-4 font-mono text-xs leading-relaxed text-ink sm:text-sm">
                  <code>{config}</code>
                </pre>
              </div>
              {error === 'verification' && (
                <p role="alert" className="mt-4 border-l-2 border-accent pl-3 text-ink" style={typography.smallText}>
                  <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.mcpSession} />
                </p>
              )}
              {error === 'unavailable' && (
                <p role="alert" className="label-mono mt-4 border-l-2 border-accent pl-3 text-ink">
                  The session service is unavailable right now. Please try again.
                </p>
              )}
              <p className="mt-4 text-muted" style={typography.smallText}>
                Claude Desktop reaches the server through <code className="font-mono text-accent">mcp-remote</code>, a
                stdio bridge. The session expires after 30 minutes. Return here to generate a new configuration when it
                expires. Treat the generated configuration as a temporary credential. URL-only connectors are not
                supported.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default McpInstallBadge;
