// ***********************************************************
// This support file is loaded before every E2E spec file.
//
// It loads custom commands and global configuration.
//
// Read more: https://on.cypress.io/configuration
// ***********************************************************

import './commands';
import { stubTurnstile } from './turnstile';

// The mocked suite never reaches Cloudflare: every spec starts with a Turnstile
// that verifies the browser. A spec that tests a failed verification calls
// stubTurnstile('fail'), whose later intercept takes precedence.
beforeEach(() => {
  stubTurnstile('pass');
});
