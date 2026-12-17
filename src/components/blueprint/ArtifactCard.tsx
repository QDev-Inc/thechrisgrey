import { useState } from 'react';
import { typography } from '../../utils/typography';
import { ARTIFACT_LABELS, type ClaudeArtifact } from '../../types/blueprint';
import Icon from '../icons/Icon';

interface ArtifactCardProps {
  artifact: ClaudeArtifact;
}

const kindIcon: Record<string, string> = {
  skill: 'stars',
  slash_command: 'terminal',
  subagent: 'hub',
  mcp_tool: 'extension',
};

export function ArtifactCard({ artifact }: ArtifactCardProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard not available — swallow silently, user can still copy manually.
    }
  };

  const downloadFilename =
    artifact.kind === 'skill' || artifact.kind === 'subagent'
      ? `${artifact.name}.md`
      : artifact.kind === 'slash_command'
        ? `${artifact.name}.md`
        : `${artifact.name}.json`;

  const handleDownload = () => {
    const blob = new Blob([artifact.body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = downloadFilename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <article className="border border-ink/20 p-5 md:p-6">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-3 min-w-0">
          <Icon
            name={kindIcon[artifact.kind] ?? 'auto_awesome'}
            className="text-accent shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2 mb-1">
              <h4 className="text-ink truncate" style={typography.cardTitleSmall}>
                {artifact.name}
              </h4>
              <span className="label-mono text-accent">{ARTIFACT_LABELS[artifact.kind] ?? artifact.kind}</span>
            </div>
            <p className="text-muted" style={typography.bodyText}>
              {artifact.description}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <button
          type="button"
          onClick={handleCopy}
          className="label-mono inline-flex min-h-11 items-center gap-1.5 border border-accent bg-accent px-3.5 text-on-accent transition-colors hover:border-ink hover:bg-ink hover:text-canvas touch-manipulation"
        >
          <Icon name={copied ? 'check' : 'content_copy'} className="text-sm" aria-hidden="true" />
          {copied ? 'Copied' : 'Copy body'}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="label-mono inline-flex min-h-11 items-center gap-1.5 border border-ink/25 px-3.5 text-muted transition-colors hover:border-ink hover:text-ink touch-manipulation"
        >
          <Icon name="download" className="text-sm" aria-hidden="true" />
          Download
        </button>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="label-mono inline-flex min-h-11 items-center gap-1.5 border border-ink/25 px-3.5 text-muted transition-colors hover:border-ink hover:text-ink touch-manipulation"
          aria-expanded={expanded}
        >
          <Icon name={expanded ? 'expand_less' : 'expand_more'} className="text-sm" aria-hidden="true" />
          {expanded ? 'Collapse' : 'Preview'}
        </button>
      </div>

      {expanded && (
        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap border border-ink/15 bg-surface p-4 font-mono text-[0.8125rem] leading-relaxed text-ink">
          {artifact.body}
        </pre>
      )}
    </article>
  );
}

export default ArtifactCard;
