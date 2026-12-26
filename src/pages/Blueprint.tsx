import { useEffect, useMemo, useRef } from 'react';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import { typography } from '../utils/typography';
import { buildWebPageSchema } from '../utils/schemas';
import { useBlueprint } from '../hooks/useBlueprint';
import { useIsFeatureEnabled } from '../hooks/useFeatureFlag';
import { BlueprintForm } from '../components/blueprint/BlueprintForm';
import { BlueprintResult } from '../components/blueprint/BlueprintResult';
import { LoadingSkeleton } from '../components/blueprint/LoadingSkeleton';
import { Waitlist } from '../components/blueprint/Waitlist';
import { RateLimitedCard } from '../components/blueprint/RateLimitedCard';
import Icon from '../components/icons/Icon';
import { ScrubDrift } from '../components/page/ScrollDrift';
import { RuleDraw } from '../components/page/ScrollMotion';
import { BUTTON_OUTLINE, EYEBROW_CLASS } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Blueprint', url: 'https://thechrisgrey.com/blueprint' },
];

const HIGHLIGHT_ITEMS: Array<{ icon: string; title: string; body: string }> = [
  {
    icon: 'schema',
    title: 'Architecture with clear tradeoffs',
    body: 'Get service recommendations, a Mermaid diagram, and the reasoning behind each choice.',
  },
  {
    icon: 'terminal',
    title: 'IaC scaffold + IAM highlights',
    body: 'Starter CDK, SAM, or Terraform with the scoped permissions you actually need.',
  },
  {
    icon: 'auto_awesome',
    title: 'Ready-to-run Claude artifacts',
    body: 'Skills, slash commands, subagents, and MCP tools tailored to the blueprint.',
  },
];

const pad = (n: number) => String(n).padStart(2, '0');

/** Poster hero: the product name as a caption, the promise as full-width display type. */
function BlueprintHero() {
  return (
    <section data-nav-clear className="relative overflow-hidden border-b border-ink/15 pt-24 pb-10 md:pt-28 md:pb-16">
      <span
        aria-hidden="true"
        className="vertical-label label-mono absolute bottom-16 left-4 hidden text-muted min-[100rem]:block"
      >
        Architect
      </span>
      <div className={PAGE_CONTAINER}>
        <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />
        <p className={`${EYEBROW_CLASS} mb-6 flex items-center gap-3`}>
          <span aria-hidden="true" className="h-px w-8 bg-accent" />
          thechrisgrey Blueprint
        </p>
        <h1 className="type-display text-balance text-[clamp(2.75rem,0.5rem+10.5vw,12rem)] text-ink">
          AWS architecture, <span className="text-accent">on demand.</span>
        </h1>
        <div className="mt-8 grid gap-6 border-t border-ink/20 pt-6 md:mt-12 lg:grid-cols-12">
          <span aria-hidden="true" className="label-mono text-muted lg:col-span-6">
            Architecture · Diagram · IaC · Cost · Artifacts
          </span>
          <p className="max-w-[34em] text-muted lg:col-span-6" style={typography.leadText}>
            Describe what you want to build and get an architecture, diagram, IaC scaffold, cost estimate, and
            ready-to-use Claude Code artifacts.
          </p>
        </div>
      </div>
    </section>
  );
}

/** What a blueprint contains, as numbered full-width rows on the inverse band. */
function Highlights() {
  return (
    <section aria-labelledby="highlights-heading" className="band-inverse py-6 md:py-10">
      {/* The rows are h3s; this keeps the outline from jumping from the h1 to them. */}
      <h2 id="highlights-heading" className="sr-only">
        What a blueprint contains
      </h2>
      <ol className={`${PAGE_CONTAINER} list-none`}>
        {HIGHLIGHT_ITEMS.map((item, index) => (
          <li key={item.title}>
            <RuleDraw />
            <div className="grid items-start gap-x-8 gap-y-4 py-9 md:py-12 lg:grid-cols-12">
              <span aria-hidden="true" className="label-mono flex items-center gap-3 text-accent lg:col-span-1 lg:pt-2">
                {pad(index + 1)}
              </span>
              <h3
                className="type-display text-balance text-[clamp(2rem,1.2rem+3.4vw,4.5rem)] text-ink lg:col-span-6"
                style={{ lineHeight: 0.9 }}
              >
                {item.title}
              </h3>
              <div className="flex items-start gap-4 lg:col-span-4 lg:col-start-9">
                <Icon name={item.icon} className="mt-0.5 shrink-0 text-2xl text-accent" aria-hidden="true" />
                <p className="max-w-[30em] text-muted" style={typography.bodyText}>
                  {item.body}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function WaitlistPlaceholder() {
  return (
    <>
      <BlueprintHero />
      <Highlights />
      {/* The one call to action, on the red field. */}
      <section data-print="hide" className="band-signal py-14 md:py-20">
        <div className={PAGE_CONTAINER}>
          <Waitlist
            heading="Be first when Blueprint goes live."
            subheading="We're opening access gradually. Join the waitlist and we'll email you when it's ready."
          />
        </div>
      </section>
      <section className="overflow-hidden bg-canvas py-10 md:py-16">
        <ScrubDrift from={0} to={-12} className="w-max pl-5 sm:pl-8 lg:pl-12">
          <p className="type-display whitespace-nowrap text-[clamp(3.5rem,15vw,17rem)] text-ink">
            Launching <span className="text-accent">soon.</span>
          </p>
        </ScrubDrift>
      </section>
    </>
  );
}

const ERROR_TITLES: Record<string, string> = {
  timeout: 'Generation took too long.',
  validation_failed: 'The model returned a low-quality blueprint.',
  invalid_input: 'Your spec needs a small fix.',
  not_configured: 'Blueprint is not configured in this environment.',
};

export default function Blueprint() {
  const { output, meta, isGenerating, error, generate, reset } = useBlueprint();
  const resultRef = useRef<HTMLDivElement | null>(null);
  const blueprintEnabled = useIsFeatureEnabled('blueprint');

  const structuredData = useMemo(
    () => [
      buildWebPageSchema({
        name: 'thechrisgrey Blueprint',
        description:
          'Describe your workload and get a production-ready AWS architecture blueprint with IaC, IAM highlights, a cost estimate, and Claude Code artifacts.',
        url: 'https://thechrisgrey.com/blueprint',
      }),
    ],
    [],
  );

  useEffect(() => {
    if (output && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [output]);

  if (!blueprintEnabled) {
    return (
      <div className="min-h-screen bg-canvas">
        <SEO
          title="Blueprint — Coming soon"
          description="thechrisgrey Blueprint turns a short spec into a production-ready AWS architecture, IaC, IAM guidance, cost estimate, and Claude Code artifacts. Join the waitlist."
          keywords="AWS architecture generator, blueprint, AI design, IaC, Claude Code skills, Christian Perez"
          url="https://thechrisgrey.com/blueprint"
          breadcrumbs={breadcrumbs}
          structuredData={structuredData}
          noindex
        />
        <WaitlistPlaceholder />
      </div>
    );
  }

  const showError = error !== null;
  const isRateLimited = error?.kind === 'rate_limited';
  const showResult = output !== null;
  const showForm = !isGenerating && !showResult && !isRateLimited;

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Blueprint"
        description="Describe what you want to build and receive an AWS architecture blueprint: Mermaid diagram, IaC scaffold, IAM highlights, cost estimate, and Claude Code artifacts."
        keywords="AWS architecture, blueprint, AWS CDK, SAM, Terraform, AI design, serverless, RAG, Christian Perez"
        url="https://thechrisgrey.com/blueprint"
        breadcrumbs={breadcrumbs}
        structuredData={structuredData}
      />

      <BlueprintHero />
      <Highlights />

      <div className="bg-canvas py-14 md:py-24">
        {showForm && (
          <section aria-labelledby="form-heading" className={`${PAGE_CONTAINER} grid gap-10 lg:grid-cols-12 lg:gap-14`}>
            <div className="lg:col-span-5">
              <p className={`${EYEBROW_CLASS} mb-5 flex items-center gap-3`}>
                <span aria-hidden="true" className="h-px w-8 bg-accent" />
                Spec
              </p>
              <h2
                id="form-heading"
                className="type-display mb-6 text-balance text-display-md text-ink"
                style={{ lineHeight: 0.9 }}
              >
                Describe your project
              </h2>
              <p className="max-w-[30em] text-muted" style={typography.bodyText}>
                Keep it short and specific. You get more useful blueprints when you name constraints (budget, latency,
                compliance) up front.
              </p>
            </div>
            <div className="min-w-0 lg:col-span-7">
              <BlueprintForm onSubmit={generate} isGenerating={isGenerating} />
            </div>
          </section>
        )}

        {isGenerating && (
          <section aria-labelledby="loading-heading" className={PAGE_CONTAINER}>
            <h2
              id="loading-heading"
              className="type-display mb-8 text-balance text-display-md text-ink"
              style={{ lineHeight: 0.9 }}
            >
              Working on your blueprint…
            </h2>
            <LoadingSkeleton />
          </section>
        )}

        {showError && !isRateLimited && (
          <div className={`${PAGE_CONTAINER} ${showForm ? 'mt-12' : ''}`}>
            <section aria-labelledby="error-heading" className="band-signal p-6 md:p-8" role="alert">
              <div className="flex items-start gap-4">
                <Icon name="error_outline" className="shrink-0 text-2xl text-ink" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 id="error-heading" className="mb-2 text-ink" style={typography.cardTitleLarge}>
                    {ERROR_TITLES[error.kind] ?? 'Something went wrong.'}
                  </h2>
                  <p className="text-ink" style={typography.bodyText}>
                    {error.message}
                  </p>
                  <button type="button" onClick={reset} className={`${BUTTON_OUTLINE} mt-5`}>
                    <Icon name="refresh" aria-hidden="true" />
                    Try again
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {isRateLimited && error && (
          <div className={PAGE_CONTAINER}>
            <RateLimitedCard message={error.message} />
          </div>
        )}

        {showResult && output && (
          <section ref={resultRef} aria-labelledby="result-heading" className={PAGE_CONTAINER}>
            <h2 id="result-heading" className="sr-only">
              Generated blueprint
            </h2>
            <BlueprintResult output={output} meta={meta} onReset={reset} />
          </section>
        )}
      </div>
    </div>
  );
}
