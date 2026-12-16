import { CREDENTIALS, type Credential } from '../data/credentials';
import { typography } from '../utils/typography';
import { slugify } from '../utils/slugify';
import Icon from './icons/Icon';
import { PAGE_CONTAINER } from './page/pageContainer';

interface CredentialsProps {
  /** Override the global list (e.g. for testing or curated subsets). */
  items?: Credential[];
  eyebrow?: string;
  heading?: string;
  /** `page` aligns to the shared page container's left edge (PagePrimitives pages). */
  align?: 'column' | 'page';
}

/**
 * Credentials & Recognition — a visible trust-signal section that mirrors the
 * data feeding the Person (and Organization) JSON-LD. Renders from the single
 * typed `CREDENTIALS` source so the visible section and the structured data
 * stay aligned (Bronze Star, Green Beret / 18D, AWS Community Builder, Anthropic
 * Academy certifications, Veteran Business of the Month).
 */
const Credentials = ({
  items = CREDENTIALS,
  eyebrow = 'Credentials & Recognition',
  heading = 'Credentials & Recognition',
  align = 'column',
}: CredentialsProps) => {
  if (!items || items.length === 0) return null;

  return (
    <section className="py-20 sm:py-24 border-t border-ink/5" aria-labelledby="credentials-heading">
      <div className={align === 'page' ? PAGE_CONTAINER : 'max-w-5xl mx-auto px-4 sm:px-6 lg:px-8'}>
        {/* Left-aligned so the heading shares an edge with the cards below it; the
            page above is a left-aligned column and a centered block broke it up. */}
        <div className="mb-10">
          <div className="inline-block px-4 py-1 bg-accent/10 border border-accent/20 rounded-full mb-6">
            <span className="text-accent text-xs uppercase tracking-widest font-medium">{eyebrow}</span>
          </div>
          <h2 id="credentials-heading" className="text-ink" style={typography.cardTitleLarge}>
            {heading}
          </h2>
        </div>

        <ul className="grid gap-4 sm:gap-5 md:grid-cols-2">
          {items.map((credential) => {
            const isLink = Boolean(credential.url);
            const Wrapper = isLink ? 'a' : 'div';
            const wrapperProps = isLink
              ? {
                  href: credential.url,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  'aria-label': `${credential.label} — open reference`,
                }
              : {};

            return (
              <li key={credential.id}>
                <Wrapper
                  {...wrapperProps}
                  className={`flex items-start gap-4 p-5 bg-surface/30 border border-ink/5 hover:border-accent/30 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent/5 transition-all duration-300 h-full ${
                    isLink ? 'group cursor-pointer' : ''
                  }`}
                >
                  <Icon
                    name={credential.icon ?? 'military_tech'}
                    className="text-accent shrink-0 text-2xl"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-accent/80 text-xs uppercase tracking-[0.2em] mb-1">{credential.category}</p>
                    <h3
                      id={slugify(credential.label)}
                      className="text-ink font-medium mb-1 group-hover:text-accent transition-colors duration-300"
                      style={typography.cardTitleSmall}
                    >
                      {credential.label}
                    </h3>
                    <p className="text-muted text-sm leading-relaxed">{credential.description}</p>
                    {credential.issuedBy && (
                      <p className="text-muted/60 text-xs mt-2">
                        {credential.url ? (
                          <span className="inline-flex items-center gap-1 text-accent/70 group-hover:text-accent transition-colors">
                            {credential.issuedBy}
                            <Icon name="open_in_new" style={{ fontSize: '12px' }} aria-hidden="true" />
                          </span>
                        ) : (
                          credential.issuedBy
                        )}
                      </p>
                    )}
                  </div>
                </Wrapper>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default Credentials;
