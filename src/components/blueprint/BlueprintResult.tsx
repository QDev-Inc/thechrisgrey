import { useMemo, useState } from 'react';
import { typography } from '../../utils/typography';
import type { BlueprintOutput, BlueprintSuccessResponse } from '../../types/blueprint';
import { ServiceList } from './ServiceList';
import { MermaidDiagram } from './MermaidDiagram';
import { CostCard } from './CostCard';
import { ArtifactCard } from './ArtifactCard';
import Icon from '../icons/Icon';

interface BlueprintResultProps {
  output: BlueprintOutput;
  meta: BlueprintSuccessResponse['meta'] | null;
  onReset: () => void;
}

const IAC_TOOL_LABELS: Record<string, string> = {
  cdk: 'AWS CDK (TypeScript)',
  sam: 'AWS SAM (YAML)',
  terraform: 'Terraform (HCL)',
};

function Divider() {
  return <div className="h-px bg-ink/20" aria-hidden="true" />;
}

function SectionHeading({ icon, title, caption }: { icon: string; title: string; caption?: string }) {
  return (
    <div className="mb-6 flex items-start gap-4">
      <Icon name={icon} className="mt-1 text-2xl text-accent" aria-hidden="true" />
      <div>
        <h3 className="type-display text-[clamp(1.875rem,1.2rem+2.4vw,3.25rem)] text-ink" style={{ lineHeight: 0.92 }}>
          {title}
        </h3>
        {caption && <p className="label-mono mt-3 text-muted">{caption}</p>}
      </div>
    </div>
  );
}

function IacBlock({ output }: { output: BlueprintOutput }) {
  const [copied, setCopied] = useState(false);
  const { iac_scaffold } = output;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(iac_scaffold.snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // swallow
    }
  };

  const language = iac_scaffold.tool === 'terraform' ? 'hcl' : iac_scaffold.tool === 'sam' ? 'yaml' : 'typescript';

  return (
    <div className="band-ink overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/20 px-4 py-1">
        <div className="flex items-baseline gap-2">
          <span className="label-mono text-accent">
            {IAC_TOOL_LABELS[iac_scaffold.tool] ?? iac_scaffold.tool.toUpperCase()}
          </span>
          <span className="label-mono text-muted">starter snippet</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="label-mono inline-flex min-h-11 items-center gap-1.5 text-ink transition-colors hover:text-accent touch-manipulation"
        >
          <Icon name={copied ? 'check' : 'content_copy'} className="text-sm" aria-hidden="true" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={`overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed text-ink language-${language}`}>
        {iac_scaffold.snippet}
      </pre>
      {iac_scaffold.rationale && (
        <div className="border-t border-ink/20 px-4 py-3">
          <p className="text-muted" style={typography.smallText}>
            <span className="text-accent">Why this tool: </span>
            {iac_scaffold.rationale}
          </p>
        </div>
      )}
    </div>
  );
}

export function BlueprintResult({ output, meta, onReset }: BlueprintResultProps) {
  const {
    architecture_summary,
    services,
    diagram_mermaid,
    iam_highlights,
    cost_estimate,
    claude_artifacts,
    next_steps,
    caveats,
  } = output;

  const hasCaveats = caveats && caveats.length > 0;
  const haikuWarnings = useMemo(() => {
    if (!meta?.haiku_verdict?.issues) return [];
    return meta.haiku_verdict.issues.filter((i) => i.severity === 'warn');
  }, [meta]);

  return (
    <div className="space-y-12 md:space-y-16" aria-label="Generated blueprint">
      <section aria-labelledby="summary-heading">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <span className="label-mono mb-4 flex items-center gap-3 text-accent">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Blueprint ready
            </span>
            <h3
              id="summary-heading"
              className="type-display text-[clamp(2.5rem,1rem+5vw,5.5rem)] text-ink"
              style={{ lineHeight: 0.9 }}
            >
              Architecture overview
            </h3>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="label-mono inline-flex min-h-12 items-center gap-2 border border-ink/25 px-5 text-muted transition-colors hover:border-ink hover:text-ink touch-manipulation"
          >
            <Icon name="restart_alt" className="text-sm" aria-hidden="true" />
            Start a new blueprint
          </button>
        </div>
        <p className="max-w-[46em] whitespace-pre-line text-muted" style={typography.readingText}>
          {architecture_summary}
        </p>

        {haikuWarnings.length > 0 && (
          <div className="mt-6 border border-ink/20 border-l-2 border-l-accent p-4">
            <p className="label-mono mb-2 text-ink">
              <Icon name="info" className="text-sm align-middle mr-1" aria-hidden="true" />
              Review notes for this blueprint:
            </p>
            <ul className="list-disc pl-6 text-muted" style={typography.smallText}>
              {haikuWarnings.map((warning, idx) => (
                <li key={idx}>
                  <span className="text-ink">{warning.field}:</span> {warning.note}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <Divider />

      <section aria-labelledby="diagram-heading" className="space-y-4">
        <SectionHeading
          icon="hub"
          title="Architecture diagram"
          caption="Rendered with Mermaid. Toggle to view the raw source."
        />
        <MermaidDiagram source={diagram_mermaid} />
      </section>

      <Divider />

      <section aria-labelledby="services-heading" className="space-y-4">
        <SectionHeading
          icon="dns"
          title="AWS services"
          caption="Every service the blueprint uses, what it does, and why it was chosen."
        />
        <ServiceList services={services} />
      </section>

      <Divider />

      <section aria-labelledby="iac-heading" className="space-y-4">
        <SectionHeading
          icon="terminal"
          title="Infrastructure-as-code"
          caption="A starter snippet you can paste into your project."
        />
        <IacBlock output={output} />
      </section>

      {iam_highlights && iam_highlights.length > 0 && (
        <>
          <Divider />
          <section aria-labelledby="iam-heading" className="space-y-4">
            <SectionHeading
              icon="verified_user"
              title="IAM highlights"
              caption="Critical permissions to scope tightly before you ship."
            />
            <ul className="list-none border-t border-ink/20">
              {iam_highlights.map((item, idx) => (
                <li key={idx} className="flex gap-3 border-b border-ink/20 py-4 text-muted" style={typography.bodyText}>
                  <Icon name="shield" className="text-accent text-sm shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Divider />

      <section aria-labelledby="cost-heading" className="space-y-4">
        <SectionHeading
          icon="payments"
          title="Cost estimate"
          caption="Estimated monthly spend based on the stated assumptions."
        />
        <CostCard cost={cost_estimate} />
      </section>

      {claude_artifacts && claude_artifacts.length > 0 && (
        <>
          <Divider />
          <section aria-labelledby="artifacts-heading" className="space-y-4">
            <SectionHeading
              icon="auto_awesome"
              title="Claude Code artifacts"
              caption="Ready-to-use skills, slash commands, subagents, and MCP tools for your project."
            />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {claude_artifacts.map((artifact, idx) => (
                <ArtifactCard key={`${artifact.kind}-${idx}`} artifact={artifact} />
              ))}
            </div>
          </section>
        </>
      )}

      {next_steps && next_steps.length > 0 && (
        <>
          <Divider />
          <section aria-labelledby="next-heading" className="space-y-4">
            <SectionHeading
              icon="play_arrow"
              title="Next steps"
              caption="A short punch list to move from blueprint to running system."
            />
            <ol className="list-none border-t border-ink/20">
              {next_steps.map((step, idx) => (
                <li
                  key={idx}
                  className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-ink/20 py-4 text-muted"
                  style={typography.bodyText}
                >
                  <span className="label-mono pt-1 text-accent" aria-hidden="true">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {hasCaveats && (
        <>
          <Divider />
          <section aria-labelledby="caveats-heading" className="space-y-4">
            <SectionHeading
              icon="report_problem"
              title="Caveats"
              caption="Things worth double-checking before you treat this as ground truth."
            />
            <ul className="list-none border-t border-ink/20">
              {caveats.map((caveat, idx) => (
                <li key={idx} className="flex gap-3 border-b border-ink/20 py-4 text-muted" style={typography.bodyText}>
                  <Icon name="warning_amber" className="mt-0.5 shrink-0 text-sm text-accent" aria-hidden="true" />
                  <span>{caveat}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="label-mono flex flex-wrap items-center justify-between gap-3 border-t border-ink/20 pt-4">
        <span className="text-muted">Generated and checked with AI.</span>
        {meta?.latency_ms != null && (
          <span className="text-muted">
            {(meta.latency_ms / 1000).toFixed(1)}s{' '}
            {meta.examples_used != null &&
              `· ${meta.examples_used} example${meta.examples_used === 1 ? '' : 's'} referenced`}
          </span>
        )}
      </div>
    </div>
  );
}

export default BlueprintResult;
