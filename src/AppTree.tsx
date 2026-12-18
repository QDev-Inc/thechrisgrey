import React from 'react';
import { BrowserRouter, StaticRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.tsx';
import LenisProvider from './components/LenisProvider.tsx';

/** The whole app. `location` set => static render for the build-time prerender. */
export default function AppTree({ location }: { location?: string }) {
  const app = (
    <HelmetProvider>
      <App />
    </HelmetProvider>
  );
  return (
    <React.StrictMode>
      <LenisProvider>
        {location === undefined ? (
          <BrowserRouter>{app}</BrowserRouter>
        ) : (
          <StaticRouter location={location}>{app}</StaticRouter>
        )}
      </LenisProvider>
    </React.StrictMode>
  );
}
