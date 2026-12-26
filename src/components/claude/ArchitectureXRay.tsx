import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { gsap } from '../../utils/gsap';
import { pipelineNodes, pipelineEdges } from '../../data/architectureNodes';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLenisContext } from '../../hooks/useLenis';
import { isMotionDisabled } from '../../utils/motion';
import { getSessionToken } from '../../utils/sessionToken';
import { isVerificationError } from '../../utils/turnstile';
import { PipelineNode } from './PipelineNode';
import { PipelineEdge } from './PipelineEdge';
import { PipelineList } from './PipelineList';
import { PipelineText } from './PipelineText';
import { useHydrated } from '../../hooks/useHydrated';
import { NodeDetailPanel } from './NodeDetailPanel';
import { TraceInput } from './TraceInput';
import { TraceResponseBubble } from './TraceResponseBubble';
import { slugify } from '../../utils/slugify';
import { PAGE_CONTAINER } from '../page/pageContainer';

const HEADING = 'What is the architecture behind Alti?';

const NODE_WIDTH = 100;
const NODE_HEIGHT = 60;

// Spacing between node centers
const DESKTOP_SPACING = 140;

/**
 * The page's anchor line (`scroll-padding-top` in src/index.css), just under
 * the fixed navigation: an answer whose top is above it is not in view, and it
 * is where Lenis and scrollIntoView land the answer.
 */
function anchorLine(): number {
  return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

const CHAT_ENDPOINT = import.meta.env.VITE_CHAT_ENDPOINT;
const SYSTEM_MESSAGE_PREFIX = '\x00SYS\x00';

type NodeState = 'dim' | 'active' | 'warning';

/** Every pipeline node set to its 'dim' resting state. */
function allDim(): Record<string, NodeState> {
  return Object.fromEntries(pipelineNodes.map((n) => [n.id, 'dim' as const]));
}

export function ArchitectureXRay() {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  // The server render cannot know the screen width, so it carries both layouts
  // and CSS shows the right one; the client keeps only that one once hydrated.
  const hydrated = useHydrated();
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [nodeStates, setNodeStates] = useState<Record<string, NodeState>>(allDim);

  // Trace state
  const [traceState, setTraceState] = useState<'idle' | 'tracing' | 'complete' | 'error'>('idle');
  const [responseContent, setResponseContent] = useState('');
  const [isSystemMessage, setIsSystemMessage] = useState(false);
  const [verificationFailed, setVerificationFailed] = useState(false);
  const [question, setQuestion] = useState('');
  // True once the stage-by-stage animation has played to its end (or was cut short).
  const [pipelineSettled, setPipelineSettled] = useState(true);

  // Refs
  const cachedTrace = useRef<{ response: string; isSystem: boolean } | null>(null);
  const replayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const responseRef = useRef<HTMLDivElement>(null);
  const { lenis } = useLenisContext();

  // The pipeline is taller than a phone screen, so a visitor watching the stages
  // light up cannot see the answer arrive beneath it. Once the answer has
  // settled and the animation has finished, bring the answer into view unless
  // it is already there.
  const answerReady = pipelineSettled && (traceState === 'complete' || traceState === 'error');
  useEffect(() => {
    const el = responseRef.current;
    if (!answerReady || !el) return;
    const rect = el.getBoundingClientRect();
    // 1px of slack: Lenis rounds the position it lands on.
    const visible = rect.top >= anchorLine() - 1 && rect.bottom <= window.innerHeight;
    if (visible) return;
    // Lenis lands it at the page's scroll-padding-top (src/index.css), clear of the nav.
    if (lenis) lenis.scrollTo(el);
    else el.scrollIntoView({ block: 'center', behavior: isMotionDisabled() ? 'auto' : 'smooth' });
  }, [answerReady, lenis]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (replayTimeoutRef.current) clearTimeout(replayTimeoutRef.current);
      abortControllerRef.current?.abort();
      timelineRef.current?.kill();
    };
  }, []);

  const nodeCount = pipelineNodes.length;

  // Node centres and viewBox for the desktop SVG (narrow screens use PipelineList).
  const { positions, viewBox } = useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {};
    for (let i = 0; i < nodeCount; i++) {
      pos[pipelineNodes[i].id] = { x: i * DESKTOP_SPACING + DESKTOP_SPACING / 2, y: NODE_HEIGHT / 2 + 10 };
    }
    return { positions: pos, viewBox: `0 0 ${nodeCount * DESKTOP_SPACING} ${NODE_HEIGHT + 20}` };
  }, [nodeCount]);

  function handleNodeClick(nodeId: string) {
    if (expandedNodeId === nodeId) {
      setExpandedNodeId(null);
      setNodeStates((prev) => {
        const next = { ...prev };
        next[nodeId] = 'dim';
        return next;
      });
    } else {
      setExpandedNodeId(nodeId);
      setNodeStates(() => ({ ...allDim(), [nodeId]: 'active' }));
    }
  }

  // Run the GSAP pipeline animation, optionally stopping at a specific node
  const runPipelineAnimation = useCallback((stopAtNodeId?: string) => {
    if (isMotionDisabled()) {
      // Set all nodes/edges active instantly
      setNodeStates(() => {
        const states: Record<string, NodeState> = {};
        for (const node of pipelineNodes) {
          if (stopAtNodeId && node.id === stopAtNodeId) {
            states[node.id] = 'warning';
            break;
          }
          states[node.id] = 'active';
        }
        // Fill remaining as dim if we stopped early
        for (const node of pipelineNodes) {
          if (!(node.id in states)) {
            states[node.id] = 'dim';
          }
        }
        return states;
      });
      setPipelineSettled(true);
      return;
    }

    // Kill any existing timeline
    timelineRef.current?.kill();

    const tl = gsap.timeline();
    timelineRef.current = tl;

    // Reset all to dim first
    setNodeStates(allDim());
    setPipelineSettled(false);

    for (let i = 0; i < pipelineNodes.length; i++) {
      const nodeId = pipelineNodes[i].id;
      const shouldStop = stopAtNodeId && nodeId === stopAtNodeId;
      const targetState: NodeState = shouldStop ? 'warning' : 'active';

      // Activate this node
      tl.to(
        {},
        {
          duration: 0.3,
          onStart: () => {
            setNodeStates((prev) => ({ ...prev, [nodeId]: targetState }));
          },
        },
      );

      if (shouldStop) break;

      // Activate the edge to the next node (if exists)
      if (i < pipelineEdges.length) {
        tl.to(
          {},
          {
            duration: 0.15,
          },
        );
      }
    }

    tl.to({}, { duration: 0.01, onStart: () => setPipelineSettled(true) });
  }, []);

  // Replay cached trace with animation
  const replayWithCache = useCallback(() => {
    if (!cachedTrace.current) return;

    setTraceState('tracing');
    setResponseContent('');
    setIsSystemMessage(false);

    runPipelineAnimation();

    // Simulate streaming the cached response
    const fullText = cachedTrace.current.response;
    const isSys = cachedTrace.current.isSystem;

    setIsSystemMessage(isSys);

    // Under reduced motion, show the full response instantly — no streaming interval
    if (isMotionDisabled()) {
      setResponseContent(fullText);
      setTraceState('complete');
      return;
    }

    const chunkSize = 8;
    let pos = 0;
    setResponseContent('');

    const interval = setInterval(() => {
      pos += chunkSize;
      if (pos >= fullText.length) {
        setResponseContent(fullText);
        setTraceState('complete');
        clearInterval(interval);
      } else {
        setResponseContent(fullText.slice(0, pos));
      }
    }, 20);
  }, [runPipelineAnimation]);

  const handleTrace = useCallback(
    async (message: string) => {
      // Always make a live API call -- the Lambda's 20/hour rate limit is the real protection
      // Kill any in-flight request or animation
      abortControllerRef.current?.abort();
      timelineRef.current?.kill();

      // Reset all state for a fresh trace
      setTraceState('tracing');
      setResponseContent('');
      setIsSystemMessage(false);
      setVerificationFailed(false);
      setExpandedNodeId(null);
      setNodeStates(allDim());
      setQuestion(message);

      // Start the pipeline animation
      runPipelineAnimation();

      const requestBody = JSON.stringify({
        messages: [{ role: 'user', content: message }],
        pageContext: {
          currentPage: '/claude',
          pageTitle: 'Claude',
          section: 'Architecture X-Ray',
          visitedPages: [],
        },
      });

      // (Any previous in-flight request was already aborted at the top of this callback.)
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 30_000);

      try {
        const token = await getSessionToken('chat');

        const response = await fetch(CHAT_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: requestBody,
          signal: controller.signal,
        });

        if (!response.ok) throw new Error('Failed to get response');

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();

        let accumulated = '';
        let isSys = false;
        let firstChunk = true;

        let done = false;
        while (!done) {
          const result = await reader.read();
          done = result.done;
          if (done) break;
          const value = result.value;

          const chunk = decoder.decode(value, { stream: true });

          if (firstChunk) {
            firstChunk = false;
            if (chunk.startsWith(SYSTEM_MESSAGE_PREFIX)) {
              isSys = true;
              accumulated = chunk.slice(SYSTEM_MESSAGE_PREFIX.length);
              setIsSystemMessage(true);
            } else {
              accumulated = chunk;
            }
          } else {
            accumulated += chunk;
          }

          setResponseContent(accumulated);
        }

        if (isSys) {
          // System message: stop animation at guardrail node with warning
          timelineRef.current?.kill();
          setPipelineSettled(true);
          setNodeStates((prev) => {
            const states: Record<string, NodeState> = {};
            // Activate nodes up to guardrail, set guardrail to warning
            let hitGuardrail = false;
            for (const node of pipelineNodes) {
              if (node.id === 'guardrail-check') {
                states[node.id] = 'warning';
                hitGuardrail = true;
              } else if (!hitGuardrail) {
                states[node.id] = 'active';
              } else {
                states[node.id] = prev[node.id] === 'active' ? 'active' : 'dim';
              }
            }
            return states;
          });
          setTraceState('error');

          // Schedule replay with cached successful response if one exists
          if (cachedTrace.current) {
            replayTimeoutRef.current = setTimeout(() => {
              replayWithCache();
            }, 2000);
          }
        } else {
          // Cache the successful response (used for error-recovery replay)
          cachedTrace.current = { response: accumulated, isSystem: false };
          setTraceState('complete');
        }
      } catch (error) {
        timelineRef.current?.kill();
        setPipelineSettled(true);
        clearTimeout(timeoutId);

        if (isVerificationError(error)) {
          setVerificationFailed(true);
        } else if (error instanceof Error && error.name === 'AbortError') {
          setResponseContent('The request timed out. Please try again.');
        } else {
          setResponseContent('Something went wrong. Please try again.');
        }
        setTraceState('error');
      } finally {
        clearTimeout(timeoutId);
        abortControllerRef.current = null;
      }
    },
    [runPipelineAnimation, replayWithCache],
  );

  const expandedNode = pipelineNodes.find((n) => n.id === expandedNodeId) ?? null;

  return (
    <section className="border-t border-ink/15 bg-canvas py-14 md:py-24">
      <div className={PAGE_CONTAINER}>
        {/* Section header */}
        <div data-print="keep-next" className="mb-10 grid items-end gap-6 md:mb-14 lg:grid-cols-12">
          <div className="lg:col-span-9">
            <p className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              How the Alti chat pipeline works
            </p>
            <h2 id={slugify(HEADING)} className="type-display text-balance text-display-lg text-ink">
              {HEADING}
            </h2>
          </div>
          <p aria-hidden="true" className="label-mono text-muted lg:col-span-3 lg:text-right">
            Fig. 01 / {String(nodeCount).padStart(2, '0')} stages
          </p>
        </div>

        {/* Pipeline: a row of boxes on wide screens, a list of stages on narrow ones. */}
        {(!hydrated || isDesktop) && (
          <div className={hydrated ? undefined : 'hidden md:block'}>
            <div className="w-full overflow-x-auto border border-ink/15 px-8 py-10">
              <svg
                viewBox={viewBox}
                className="w-full"
                style={{ minWidth: nodeCount * DESKTOP_SPACING }}
                // A group, not an image: role="img" makes its children
                // presentational, which hid the stage buttons from screen readers.
                role="group"
                aria-label="Architecture pipeline diagram showing the Alti chat data flow"
              >
                {/* Edges first (behind nodes) */}
                {pipelineEdges.map((edge) => {
                  const fromPos = positions[edge.from];
                  const toPos = positions[edge.to];
                  if (!fromPos || !toPos) return null;

                  const isActive =
                    nodeStates[edge.from] === 'active' ||
                    nodeStates[edge.to] === 'active' ||
                    nodeStates[edge.from] === 'warning' ||
                    nodeStates[edge.to] === 'warning';

                  return (
                    <PipelineEdge
                      key={`${edge.from}-${edge.to}`}
                      edge={edge}
                      x1={fromPos.x + NODE_WIDTH / 2}
                      y1={fromPos.y}
                      x2={toPos.x - NODE_WIDTH / 2}
                      y2={toPos.y}
                      state={isActive ? 'active' : 'dim'}
                    />
                  );
                })}

                {/* Nodes */}
                {pipelineNodes.map((node) => {
                  const pos = positions[node.id];
                  if (!pos) return null;

                  return (
                    <PipelineNode
                      key={node.id}
                      node={node}
                      state={nodeStates[node.id]}
                      isExpanded={expandedNodeId === node.id}
                      onClick={() => handleNodeClick(node.id)}
                      x={pos.x}
                      y={pos.y}
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        )}
        {(!hydrated || !isDesktop) && (
          <div className={hydrated ? undefined : 'md:hidden'}>
            <PipelineList
              nodes={pipelineNodes}
              edges={pipelineEdges}
              nodeStates={nodeStates}
              expandedNodeId={expandedNodeId}
              onNodeClick={handleNodeClick}
            />
          </div>
        )}

        {/* Every stage's details, readable without a click. */}
        <PipelineText />

        {/* Trace input */}
        <TraceInput onTrace={handleTrace} disabled={traceState === 'tracing'} />

        {/* Trace response bubble */}
        {traceState !== 'idle' && (
          <div ref={responseRef}>
            <TraceResponseBubble
              content={responseContent}
              isStreaming={traceState === 'tracing'}
              isSystemMessage={isSystemMessage}
              question={question}
              verificationFailed={verificationFailed}
            />
          </div>
        )}

        {/* Detail panel below SVG */}
        <NodeDetailPanel
          node={expandedNode}
          onClose={() => {
            setExpandedNodeId(null);
            setNodeStates(allDim());
          }}
        />
      </div>
    </section>
  );
}
