import type { ResponsiveImageSource } from '../components/ResponsiveImage';
import braketCover from '../assets/talks/braket-01.jpg?responsive';
import braketMentalModel from '../assets/talks/braket-02.jpg?responsive';
import braketGates from '../assets/talks/braket-05.jpg?responsive';
import braketFleet from '../assets/talks/braket-11.jpg?responsive';
import braketHardware from '../assets/talks/braket-15.jpg?responsive';
import braketFirstHour from '../assets/talks/braket-20.jpg?responsive';

/** One slide shown on the site: the image plus what it says, for the alt text. */
export interface TalkSlide {
  src: ResponsiveImageSource;
  alt: string;
}

export interface Talk {
  id: string;
  title: string;
  /** Who it was given to. */
  audience: string;
  year: string;
  slideCount: number;
  summary: string;
  cover: TalkSlide;
  slides: TalkSlide[];
}

/**
 * Talks and decks Christian has written and presented, newest first: /aws lists
 * them in this order and /contact shows the first as the "Recent talk"
 * (Talks.test.tsx checks the order by year).
 */
export const TALKS: Talk[] = [
  {
    id: 'amazon-braket-click-by-click',
    title: 'Amazon Braket, click by click',
    audience: 'AWS User Group Clarksville',
    year: '2026',
    slideCount: 21,
    summary:
      'A beginner field guide to everything between opening the AWS Console and running a first program on a real quantum computer: the five setup gates that fail a first job, the device fleet, managed notebooks, a Bell state for $0, and the spending caps that keep a first hour on real hardware under ten dollars.',
    cover: {
      src: braketCover,
      alt: 'Title slide: Amazon Braket, click by click. Everything between opening the AWS Console and running your first program on a real quantum computer.',
    },
    slides: [
      {
        src: braketMentalModel,
        alt: 'Slide: The 30-second mental model. Simulators, QPUs and the glue, in a build, test, run, analyze loop.',
      },
      {
        src: braketGates,
        alt: 'Slide: Five gates between you and a first job. Third-party terms, execution roles, right Region, device status and spending cap.',
      },
      {
        src: braketFleet,
        alt: 'Slide: The device fleet, mid-2026. Devices online, simulators and QPUs, and how to program against device properties.',
      },
      {
        src: braketHardware,
        alt: 'Slide: One line to real hardware. Swapping the local simulator for a QPU device ARN, with a cost tracker.',
      },
      {
        src: braketFirstHour,
        alt: 'Slide: Your first hour on Braket. Eight timed steps from enabling third-party devices to running a Bell state on a QPU.',
      },
    ],
  },
];
