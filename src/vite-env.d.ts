/// <reference types="vite/client" />

declare global {
  interface Window {
    /**
     * Set to true by a useEffect in src/components/SEO.tsx once React has
     * committed the per-route <head> tags. The build-time prerender crawl
     * (Recommendation 3 Part B) polls this flag instead of network idle, because
     * the WebGL/GSAP work never lets the page reach a true idle state.
     */
    __PRERENDER_READY__?: boolean;
    /**
     * Set by src/main.tsx during the prerender crawl only: renders the current
     * route with react-dom/server so the crawl can save hydratable markup.
     */
    __PRERENDER_STATIC_MARKUP__?: () => Promise<string>;
  }
}

export {};
