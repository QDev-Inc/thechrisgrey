import { typography } from '../../utils/typography';
import { Waitlist } from './Waitlist';
import Icon from '../icons/Icon';

interface RateLimitedCardProps {
  message: string;
}

export function RateLimitedCard({ message }: RateLimitedCardProps) {
  return (
    <div className="space-y-12">
      <div
        className="border border-ink/20 border-l-2 border-l-accent bg-surface p-6 md:p-8"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-start gap-3">
          <Icon name="hourglass_bottom" className="text-accent shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="mb-2 text-ink" style={typography.cardTitleLarge}>
              You've used your free blueprint for this 30-day window.
            </h3>
            <p className="text-muted" style={typography.bodyText}>
              {message}
            </p>
            <p className="mt-3 text-muted" style={typography.smallText}>
              The free tier includes a limited number of architecture generations. A higher-limit Pro tier is coming —
              join the waitlist below to hear about it first.
            </p>
          </div>
        </div>
      </div>

      <Waitlist
        heading="Want more blueprints?"
        subheading="Join the Pro waitlist for higher limits, private blueprints, and priority generation."
      />
    </div>
  );
}

export default RateLimitedCard;
