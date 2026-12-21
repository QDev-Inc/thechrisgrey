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
    <section className="border-t border-ink/15 py-16 md:py-24" aria-labelledby="credentials-heading">
      <div className={align === 'page' ? PAGE_CONTAINER : 'px-5 sm:px-8 lg:px-12'}>
        <div className="mb-10 md:mb-14">
          <p className="label-mono mb-4 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            {eyebrow}
          </p>
          <h2 id="credentials-heading" className="text-ink" style={typography.sectionHeader}>
            {heading}
          </h2>
        </div>

        {/* A ruled ledger, two columns on wide screens, instead of a grid of cards. */}
        <ul className="grid border-t border-ink/20 md:grid-cols-2 md:gap-x-12">
          {items.map((credential, index) => {
            // A credential with a reference links its title, inside the h3 and
            // stretched over the row (stretched-link): the link is named by the
            // credential, and the heading is not inside a link.
            const isLink = Boolean(credential.url);

            return (
              <li key={credential.id} className="border-b border-ink/20">
                <div
                  className={`flex h-full items-start gap-4 py-6 transition-colors duration-300 ${
                    isLink ? 'group relative' : ''
                  }`}
                >
                  <span aria-hidden="true" className="label-mono w-7 shrink-0 pt-1 text-accent">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="label-mono mb-2 text-muted">{credential.category}</p>
                    <h3
                      id={slugify(credential.label)}
                      className="mb-2 text-ink transition-colors duration-300 group-hover:text-accent"
                      style={typography.cardTitleLarge}
                    >
                      {isLink ? (
                        <a
                          href={credential.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="stretched-link touch-manipulation"
                        >
                          {credential.label}
                        </a>
                      ) : (
                        credential.label
                      )}
                    </h3>
                    <p className="text-muted" style={typography.smallText}>
                      {credential.description}
                    </p>
                    {credential.issuedBy && (
                      <p className="label-mono mt-3 text-muted">
                        {credential.url ? (
                          <span className="inline-flex items-center gap-1 text-accent">
                            {credential.issuedBy}
                            <Icon name="open_in_new" style={{ fontSize: '12px' }} aria-hidden="true" />
                          </span>
                        ) : (
                          credential.issuedBy
                        )}
                      </p>
                    )}
                  </div>
                  <Icon
                    name={credential.icon ?? 'military_tech'}
                    className="shrink-0 text-2xl text-ink/40 transition-colors duration-300 group-hover:text-accent"
                    aria-hidden="true"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default Credentials;
