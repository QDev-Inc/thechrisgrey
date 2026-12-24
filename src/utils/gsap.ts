import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { provideScrollKit } from './scrollKit';

/**
 * The one module that imports GSAP. Import it statically only from pages that
 * animate with it and from their own components; shared code goes through
 * `scrollKit.ts`, which this module fills in as it loads.
 */
gsap.registerPlugin(ScrollTrigger);
provideScrollKit({ gsap, ScrollTrigger });

export { gsap, ScrollTrigger };
