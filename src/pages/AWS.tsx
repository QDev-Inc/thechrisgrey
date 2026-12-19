import { SEO } from '../components/SEO';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import awsCommunityBuilder from '../assets/aws-community-builder-hero-4x3.webp?responsive';
import { buildWebPageSchema, buildCredentialSchema, awsFAQs } from '../utils/schemas';
import { ogImageForUrl } from '../utils/ogCards';
import { InfraTopology } from '../components/aws/InfraTopology';
import Certifications from '../components/aws/Certifications';
import Talks from '../components/aws/Talks';
import FAQSection from '../components/aeo/FAQSection';
import NumberedQA from '../components/page/NumberedQA';
import { ScrubDrift } from '../components/page/ScrollMotion';
import { PageHero, PhotoFrame } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { AWS_CERTIFICATIONS, awsCertificationTitle } from '../data/awsCertifications';

/**
 * `sizes` for the hero photo: the width the picture is DRAWN at, not the frame
 * width. The master is a 4:3 crop (the phone frame's shape); from md the frame
 * is square, so `object-cover` fills its height and draws the image 4/3 as wide
 * as the frame. Choosing by frame width upscaled the photo 1.2-1.6x. The square
 * is PageHero's 0.8fr media column (40% of the container less the 56px gap):
 * 515px at the 90rem container, with 48px gutters from lg and 32px at md.
 */
const HERO_PHOTO_SIZES =
  '(min-width: 90rem) 687px, (min-width: 64rem) calc(53.33vw - 81px), (min-width: 48rem) calc(53.33vw - 64px), calc(100vw - 40px)';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Amazon Web Services', url: 'https://thechrisgrey.com/aws' },
];

const AWS = () => {
  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Amazon Web Services"
        description="Christian Perez is an AWS Community Builder in AI Engineering with twelve active AWS Certifications, building cloud-native AI on Amazon Bedrock and serverless."
        keywords="AWS Community Builder, AWS Certified, AWS Certifications, AI Engineering, Amazon Bedrock, cloud architecture, serverless, Christian Perez AWS, Amazon Web Services"
        url="https://thechrisgrey.com/aws"
        imageAlt="AWS Community Builder in AI Engineering — Christian Perez"
        breadcrumbs={breadcrumbs}
        faq={awsFAQs}
        structuredData={[
          buildWebPageSchema({
            name: 'Amazon Web Services - Christian Perez',
            description: 'Christian Perez is an AWS Community Builder in AI Engineering.',
            url: 'https://thechrisgrey.com/aws',
            image: ogImageForUrl('https://thechrisgrey.com/aws'),
          }),
          // Page-specific EducationalOccupationalCredential for the visible
          // AWS Community Builder recognition (VAL-SD-006). Sits outside the
          // global Person.hasCredential array so the page asserts the
          // credential it documents.
          buildCredentialSchema({
            name: 'AWS Community Builder — AI Engineering',
            description:
              'Recognized builder in the AI Engineering track of the AWS Community Builders program, awarded by Amazon Web Services.',
            credentialCategory: 'Community Program Membership',
            // The credential's own URL — the AWS Community Builders program page
            // where this recognition is published (VAL-SD-006 requires a url
            // where available).
            url: 'https://aws.amazon.com/developer/community/community-builders/',
            recognizedBy: {
              name: 'Amazon Web Services',
              url: 'https://aws.amazon.com/developer/community/community-builders/',
            },
          }),
          // One credential node per AWS Certification shown in the badge wall.
          ...AWS_CERTIFICATIONS.map((certification) =>
            buildCredentialSchema({
              name: awsCertificationTitle(certification),
              description: `${awsCertificationTitle(certification)}, issued by Amazon Web Services and held by Christian Perez.`,
              credentialCategory: 'Professional Certification',
              url: `https://aws.amazon.com/certification/certified-${certification.id}/`,
              recognizedBy: { name: 'Amazon Web Services', url: 'https://aws.amazon.com/certification/' },
            }),
          ),
        ]}
      />

      <PageHero
        breadcrumbs={breadcrumbs}
        eyebrow="Community Builder · 12× AWS Certified"
        title="Amazon Web Services"
        titleSuffix="- AWS Community Builder in AI Engineering"
        summary={AEO_SUMMARIES['/aws']}
        media={
          <PhotoFrame
            src={awsCommunityBuilder}
            alt="Christian Perez - AWS Community Builder"
            sizes={HERO_PHOTO_SIZES}
            className="aspect-[4/3] md:aspect-[1/1]"
            position="14% 50%"
            priority
            color
          />
        }
      />

      {/* The recognition itself, as the page's one red field. */}
      <section className="band-signal relative overflow-hidden py-14 md:py-20">
        <span
          aria-hidden="true"
          className="vertical-label label-mono absolute bottom-10 left-4 hidden text-ink min-[100rem]:block"
        >
          Recognition
        </span>
        <div className={PAGE_CONTAINER}>
          <ScrubDrift from={2} to={-2}>
            <p className="type-display text-[clamp(3.25rem,1rem+11vw,13rem)] text-ink">
              AWS <span className="text-accent">Community Builder</span>
            </p>
          </ScrubDrift>
          <div className="mt-6 flex items-end justify-between gap-6 border-t border-ink/40 pt-5 md:mt-10">
            <ScrubDrift from={0} to={14}>
              <p className="font-serif text-[clamp(2.25rem,1rem+5vw,6rem)] italic leading-none text-ink">
                AI Engineering
              </p>
            </ScrubDrift>
            <span aria-hidden="true" className="label-mono hidden pb-2 text-ink sm:block">
              Amazon Web Services
            </span>
          </div>
        </div>
      </section>

      {/* The program, the track and what it means: three numbered questions. */}
      <section className="band-inverse py-6 md:py-10">
        <div className={PAGE_CONTAINER}>
          <NumberedQA index={0} question="What is the AWS Community Builders program?">
            The <span className="text-ink">AWS Community Builders</span> program provides technical resources,
            mentorship, and networking opportunities to AWS enthusiasts and emerging thought leaders who are passionate
            about sharing knowledge and connecting with the technical community.
          </NumberedQA>
          <NumberedQA index={1} question="How did Christian join the AI Engineering track?">
            I was accepted into the program under the <span className="text-accent">AI Engineering</span> track,
            reflecting the work I do every day at <span className="text-ink">Altivum Inc.</span> — building production
            AI systems on AWS, from RAG-powered conversational agents to serverless inference pipelines and intelligent
            document processing.
          </NumberedQA>
          <NumberedQA index={2} question="What does being a Community Builder mean?">
            This isn't a certification or a partnership. It's a{' '}
            <span className="text-ink">recognition of builders</span> — people who are actively creating, learning, and
            sharing in the AWS ecosystem. For me, it's an extension of the same mission: translating complex cloud and
            AI capabilities into real-world impact.
          </NumberedQA>
        </div>
      </section>

      {/* The certification badges, in AWS's colours. */}
      <Certifications />

      {/* Infrastructure Topology */}
      <InfraTopology />

      {/* Decks written for the AWS community. */}
      <Talks />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={awsFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004, VAL-SD-007). */}
      <FAQSection faqs={awsFAQs} align="page" />

      <NewsletterCTA
        source="aws"
        heading="Stay sharp on AWS + AI"
        blurb="Field notes on building with Amazon Bedrock, serverless, and agentic AI on AWS. No spam; unsubscribe anytime."
      />

      <CrossLinkBand
        heading="Explore more"
        eyebrow="Keep exploring"
        links={[
          {
            to: '/claude',
            label: 'Claude in Production',
            description:
              "How Christian ships agentic systems with Anthropic's Claude and the Anthropic Academy certifications behind them.",
          },
          {
            to: '/altivum',
            label: 'Altivum Inc.',
            description: 'The veteran-founded firm where this AWS work becomes production AI for real-world missions.',
          },
          {
            to: '/about',
            label: 'About Christian',
            description: 'From Special Forces medic (18D) to AWS Community Builder in AI engineering.',
          },
        ]}
      />
    </div>
  );
};

export default AWS;
