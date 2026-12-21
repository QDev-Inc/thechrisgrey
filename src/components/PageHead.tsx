import { useLayoutEffect, type ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { dropSupersededPageHead, markPageHead } from '../utils/pageHead';

/**
 * The one way a component puts tags in <head>: react-helmet-async's Helmet,
 * with every hoisted tag marked as the page's own (see src/utils/pageHead.ts).
 * On a visit that boots with createRoot, the first PageHead to commit removes
 * the copy of those tags the prerender saved, which React does not adopt.
 * Use it instead of Helmet (a test fails on any other import of Helmet).
 */
export function PageHead({ children }: { children: ReactNode }) {
  // A layout effect runs in the commit that inserted this component's tags,
  // before the browser paints or any other script reads the head.
  useLayoutEffect(dropSupersededPageHead, []);
  return <Helmet>{markPageHead(children)}</Helmet>;
}
