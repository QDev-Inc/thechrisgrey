import ViewTransitionLink from '../ViewTransitionLink';
import { askToolName, MCP_ANONYMOUS_TOOL_CALLS_LIVE } from '../../data/mcpEndpoint';
import { typography } from '../../utils/typography';

/**
 * For an agent that reads /chat (often with no JavaScript, so no chat): where
 * SMEE answers it directly, and the site's guide. `openAccess` is whether the
 * deployed MCP server takes tool calls without a session token.
 */
const AgentNote = ({ openAccess = MCP_ANONYMOUS_TOOL_CALLS_LIVE }: { openAccess?: boolean }) => {
  const session = (
    <ViewTransitionLink to="/claude#mcp" className="link-underline text-accent">
      /claude
    </ViewTransitionLink>
  );
  return (
    <p
      className="border-b border-ink/15 px-5 py-3 text-muted sm:px-8 lg:border-b-0 lg:pl-12 lg:pr-6"
      style={typography.smallText}
    >
      <span className="label-mono text-ink">For AI agents:</span> SMEE also answers over MCP as the{' '}
      <code className="font-mono text-ink">{askToolName(openAccess)}</code> tool,{' '}
      {openAccess ? <>with no token needed. Setup is on {session}</> : <>with a session from {session}</>}. The guide to
      this site is{' '}
      <a href="/llms.txt" className="link-underline text-accent">
        /llms.txt
      </a>
      .
    </p>
  );
};

export default AgentNote;
