import {
  AWS_CERTIFICATIONS,
  awsCertificationTitle,
  awsCertificationsByLevel,
  type AwsCertification,
} from '../../data/awsCertifications';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { PAGE_CONTAINER } from '../page/pageContainer';
import { Reveal } from '../page/ScrollMotion';

export const CERTIFICATIONS_HEADING = 'AWS Certifications';

const pad = (n: number) => String(n).padStart(2, '0');

interface CertificationsProps {
  /** Override the list, for tests. */
  certifications?: AwsCertification[];
}

/**
 * The AWS Certification badges, in AWS's own colours, grouped by level as
 * ruled rows. The badges are the only colour in the section.
 */
const Certifications = ({ certifications = AWS_CERTIFICATIONS }: CertificationsProps) => {
  if (certifications.length === 0) return null;
  const groups = awsCertificationsByLevel(certifications);

  return (
    <section
      className="border-t border-ink/15 bg-canvas py-14 md:py-24"
      aria-labelledby={slugify(CERTIFICATIONS_HEADING)}
    >
      <div className={PAGE_CONTAINER}>
        <div className="mb-10 grid items-end gap-8 md:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <p className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Certified by Amazon Web Services
            </p>
            <h2
              id={slugify(CERTIFICATIONS_HEADING)}
              className="type-display text-balance text-[clamp(2.5rem,1rem+6.4vw,7.5rem)] text-ink"
            >
              {CERTIFICATIONS_HEADING}
            </h2>
          </div>
          <p className="flex items-baseline gap-4 lg:col-span-4 lg:justify-end">
            <span className="type-display text-[clamp(4rem,2rem+6vw,8rem)] leading-none text-accent">
              {pad(certifications.length)}
            </span>
            <span className="label-mono text-muted">
              Active
              <br />
              certifications
            </span>
          </p>
        </div>

        <Reveal>
          {groups.map((group) => (
            <div
              key={group.level}
              data-reveal
              className="grid gap-x-8 gap-y-6 border-t border-ink/20 py-8 md:py-10 lg:grid-cols-12"
            >
              <div className="flex items-baseline justify-between gap-4 lg:col-span-3 lg:block">
                <h3
                  id={slugify(`${group.level} certifications`)}
                  className="text-ink"
                  style={typography.cardTitleLarge}
                >
                  {group.level}
                </h3>
                <p className="label-mono text-muted lg:mt-3">{pad(group.certifications.length)}</p>
              </div>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:col-span-9 xl:grid-cols-5">
                {group.certifications.map((certification) => {
                  const title = awsCertificationTitle(certification);
                  return (
                    <li key={certification.id} className="min-w-0">
                      <div className="relative w-fit">
                        <img
                          src={certification.badge}
                          alt={`${title} badge`}
                          width={400}
                          height={400}
                          loading="lazy"
                          decoding="async"
                          className="size-32 object-contain md:size-36"
                        />
                        {certification.earlyAdopterBadge && (
                          <img
                            src={certification.earlyAdopterBadge}
                            alt={`${title} Early Adopter badge`}
                            width={400}
                            height={400}
                            loading="lazy"
                            decoding="async"
                            className="absolute -right-10 -bottom-3 size-20 object-contain md:-right-12 md:size-24"
                          />
                        )}
                      </div>
                      <p className="mt-5 text-ink" style={typography.cardTitleSmall}>
                        {certification.name}
                      </p>
                      <p className="label-mono mt-2 text-muted">
                        {certification.level}
                        {certification.earlyAdopterBadge && <span className="text-accent"> · Early Adopter</span>}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
};

export default Certifications;
