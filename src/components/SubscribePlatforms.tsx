import { PodcastPlatform } from '../types/podcast';
import { PlatformIcon } from './PodcastPlatformIcons';
import { trackEvent } from '../utils/analytics';

interface SubscribePlatformsProps {
  platforms: PodcastPlatform[];
}

const SubscribePlatforms = ({ platforms }: SubscribePlatformsProps) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {platforms.map((platform) => (
        <a
          key={platform.name}
          href={platform.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('Podcast Subscribe', { platform: platform.name })}
          className="flex flex-col items-center justify-center p-6 rounded-lg border border-ink/10 bg-ink/5 hover:border-accent hover:bg-ink/10 transition-all duration-200 group"
        >
          <PlatformIcon
            icon={platform.icon}
            className="w-8 h-8 mb-3 text-muted group-hover:text-accent transition-colors"
          />
          <span className="text-sm text-muted group-hover:text-ink transition-colors font-medium">{platform.name}</span>
        </a>
      ))}
    </div>
  );
};

export default SubscribePlatforms;
