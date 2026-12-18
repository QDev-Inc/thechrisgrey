export interface PipelineNodeData {
  id: string;
  label: string;
  sublabel: string;
  service: string;
  description: string;
  config: Record<string, string>;
  reasoning: string;
}

export interface PipelineEdgeData {
  from: string;
  to: string;
  estimatedLatencyMs: string;
}

export const pipelineNodes: PipelineNodeData[] = [
  {
    id: 'user-input',
    label: 'User Input',
    sublabel: 'Browser',
    service: 'React Frontend',
    description:
      'The visitor types a message in the chat interface. The message is validated client-side (4000 char limit) before it is sent.',
    config: {
      'Max Length': '4,000 characters',
      Framework: 'React 19 + TypeScript',
      Component: 'TraceInput.tsx',
    },
    reasoning:
      'Client-side validation prevents oversized payloads from reaching the Lambda, reducing unnecessary invocations and costs.',
  },
  {
    id: 'session-token',
    label: 'Session',
    sublabel: 'Token',
    service: 'Cloudflare Turnstile + session-token Lambda',
    description:
      'The browser passes a Cloudflare Turnstile check, and an issuer Lambda returns a short-lived token scoped to chat. The token is cached and sent as a bearer header with each message.',
    config: {
      'Bot Check': 'Cloudflare Turnstile',
      'Token Lifetime': '30 minutes',
      Scope: 'chat',
      Header: 'Authorization: Bearer',
    },
    reasoning:
      'The signing secret stays on the server. An earlier version signed requests in the browser, which put the key in the shipped JavaScript where anyone could read it.',
  },
  {
    id: 'lambda-handler',
    label: 'Lambda',
    sublabel: 'Handler',
    service: 'AWS Lambda -- Streaming Function',
    description:
      'Receives the request, verifies the session token, applies the rate limit, validates input structure, and orchestrates the downstream pipeline.',
    config: {
      Function: 'thechrisgrey-chat-stream',
      Runtime: 'Node.js 22.x',
      Region: 'us-east-1',
      Streaming: 'awslambda.streamifyResponse()',
    },
    reasoning:
      'Lambda Function URLs with streaming enabled provide sub-second time-to-first-byte without API Gateway overhead or WebSocket complexity.',
  },
  {
    id: 'guardrail-check',
    label: 'Guardrail',
    sublabel: 'Check',
    service: 'Amazon Bedrock Guardrails',
    description:
      'Screens the user message against content policies before it reaches the model. Blocks prompt attacks, hate speech, and off-topic requests.',
    config: {
      Filters: 'PROMPT_ATTACK, HATE, SEXUAL, VIOLENCE, MISCONDUCT',
      'Denied Topics': 'Code assistance, general trivia, other public figures',
    },
    reasoning:
      'Pre-inference guardrails reject harmful content before it reaches the model, saving cost and ensuring the AI agent stays on-topic.',
  },
  {
    id: 'rag-retrieval',
    label: 'RAG',
    sublabel: 'Retrieval',
    service: 'Sanity Content Lake + podcast transcript index',
    description:
      'Searches the published biography entries in Sanity and a packaged index of podcast transcripts, then passes the best matches to the model as context.',
    config: {
      'Biography Source': 'Published Sanity entries',
      'Podcast Source': 'Transcript index, 659 passages',
      Matching: 'Keyword ranking',
      'Designed For': 'Bedrock Knowledge Bases + S3 Vectors',
    },
    reasoning:
      'Retrieval grounds the answer in verified biographical content. The pipeline was built on Bedrock Knowledge Bases with S3 Vectors and returns there once Amazon Bedrock is enabled on the new AWS account.',
  },
  {
    id: 'model-inference',
    label: 'Model',
    sublabel: 'Inference',
    service: 'Cloudflare Workers AI, through an authenticated Worker',
    description:
      'The model writes a response from the conversation history and the retrieved context. Alti was built on Claude Haiku 4.5 through Amazon Bedrock. Since the site moved AWS accounts in November 2026, Mistral Small 3.1 has been standing in until Bedrock is enabled on the new account.',
    config: {
      'Current Model': 'Mistral Small 3.1',
      'Designed For': 'Claude Haiku 4.5 on Amazon Bedrock',
      'Max Tokens': '350',
      Temperature: '0.6',
    },
    reasoning:
      'The agent loop talks to the model through one adapter, so the provider can change without touching the tools, the guardrails or the frontend. The 350 token limit and 0.6 temperature keep responses concise.',
  },
  {
    id: 'streaming-response',
    label: 'Stream',
    sublabel: 'Response',
    service: 'Lambda Function URL -- Streaming',
    description:
      'The response streams back through the Lambda Function URL to the browser. The frontend reads the stream chunk-by-chunk and renders text progressively.',
    config: {
      Protocol: 'HTTP chunked transfer',
      CORS: 'thechrisgrey.com',
      'Client Timeout': '45 seconds',
      'Sliding Window': '20 messages',
    },
    reasoning:
      'Streaming provides immediate feedback (sub-second first token) rather than waiting for the full response. The 20-message sliding window bounds context and cost.',
  },
];

export const pipelineEdges: PipelineEdgeData[] = [
  { from: 'user-input', to: 'session-token', estimatedLatencyMs: '~1ms' },
  { from: 'session-token', to: 'lambda-handler', estimatedLatencyMs: '~50ms' },
  { from: 'lambda-handler', to: 'guardrail-check', estimatedLatencyMs: '~120ms' },
  { from: 'guardrail-check', to: 'rag-retrieval', estimatedLatencyMs: '~300ms' },
  { from: 'rag-retrieval', to: 'model-inference', estimatedLatencyMs: '~1.2s' },
  { from: 'model-inference', to: 'streaming-response', estimatedLatencyMs: '~10ms' },
];
