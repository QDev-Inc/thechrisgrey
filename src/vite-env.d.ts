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
    /**
     * Set by src/main.tsx during the prerender crawl only: the regular
     * expression source of every path the app routes to a page of its own
     * (appRoutePatternSource in src/routes.ts). scripts/prerender.js writes it
     * into dist/404.html for public/theme-init.js.
     */
    __PRERENDER_APP_ROUTES__?: string;
    /**
     * Set by BlogPost during the prerender crawl only: the post it fetched,
     * which scripts/prerender.js embeds as a JSON data block (see
     * src/sanity/embeddedPost.ts).
     */
    __PRERENDER_POST_DATA__?: import('./sanity/embeddedPost').PrerenderPostData;
  }
}

export {};
