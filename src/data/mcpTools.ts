/**
 * The MCP server's tools, for llms.txt (through agentAccess.ts) and the install
 * section on /claude. `mcpToolsFor(false)` is the server that needs a session
 * token for every call; `mcpToolsFor(true)` is the one with the anonymous
 * tiers, which MCP_ANONYMOUS_TOOL_CALLS_LIVE (mcpEndpoint.ts) says is deployed.
 * agentAccess.test.ts holds the names, the order and the limits to the Lambda's.
 */
import { askToolName, MCP_ANONYMOUS_TOOL_CALLS_LIVE } from './mcpEndpoint';

export interface AgentTool {
  /** The tool's name in `tools/list`. */
  name: string;
  /** What it does, in a line. `tools/list` carries the full description and input schema. */
  summary: string;
  /**
   * The limit on calls without a token, stated once the anonymous tiers are
   * live, or null for a tool that always needs a session token.
   */
  anonymousLimit: string | null;
}

const READ_LIMIT = '120 calls per hour per IP address';

/** The tools a server lists, in its order. */
export function mcpToolsFor(anonymousTiers: boolean): readonly AgentTool[] {
  const essays: AgentTool[] = [
    {
      name: 'search_blog',
      summary:
        "Search Christian's essays by keyword or short phrase; returns up to 5 posts with titles, excerpts and URLs.",
      anonymousLimit: READ_LIMIT,
    },
    {
      name: 'get_blog_post',
      summary: 'The full text of one essay by its slug, with its date, tags and series.',
      anonymousLimit: READ_LIMIT,
    },
  ];
  const ask: AgentTool = {
    name: askToolName(anonymousTiers),
    summary:
      'Ask SMEE, Christian’s AI agent, one question about Christian, his companies, The Vector Podcast, his book or his service; returns a short answer grounded in his published writing.',
    anonymousLimit: '10 calls per hour per IP address',
  };
  if (!anonymousTiers) return [...essays, ask];
  return [
    ...essays,
    {
      name: 'list_podcast_episodes',
      summary: 'Every episode of The Vector Podcast, newest first.',
      anonymousLimit: READ_LIMIT,
    },
    {
      name: 'search_podcast',
      summary: 'Find what was said on the podcast; returns quotes with timestamped links to the recording.',
      anonymousLimit: READ_LIMIT,
    },
    {
      name: 'get_page',
      summary: 'One page of this site as text: its summary and its questions and answers.',
      anonymousLimit: READ_LIMIT,
    },
    {
      name: 'get_contact_options',
      summary: 'The ways to reach Christian and the topics the contact form takes.',
      anonymousLimit: READ_LIMIT,
    },
    {
      name: 'draft_contact_message',
      summary: 'Prepare a message to Christian as a filled-in form link and a mailto link. It sends nothing.',
      anonymousLimit: READ_LIMIT,
    },
    ask,
    {
      name: 'subscribe_newsletter',
      summary:
        "Start a newsletter or Blueprint waitlist signup. Nothing is subscribed until the address's owner confirms from their inbox.",
      anonymousLimit: '3 calls per hour per IP address, 1 per day per inbox',
    },
    {
      name: 'send_contact_message',
      summary:
        'Send Christian a message for the person you are helping. It is delivered once they press Send on the link emailed to them.',
      anonymousLimit: '3 calls per hour per IP address, 2 per day per inbox',
    },
  ];
}

/** The tools the deployed server lists, in its order. */
export const MCP_TOOLS = mcpToolsFor(MCP_ANONYMOUS_TOOL_CALLS_LIVE);
