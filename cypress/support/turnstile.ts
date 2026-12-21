/**
 * Cloudflare Turnstile for the mocked E2E suite.
 *
 * CI builds with a placeholder site key (`ci-placeholder-turnstile`), which the
 * real challenge rejects. Every surface that needs a session token (chat, the
 * MCP session, Forget me) stops and explains when Turnstile cannot verify the
 * browser (`VerificationError` in src/utils/turnstile.ts), so with the real
 * script those specs would never reach their stubbed backend. The support file
 * therefore answers the script request with a stand-in that implements the
 * calls the app makes (render, execute, remove, reset) and settles each widget
 * the way the spec asks: `pass` hands back a token, `fail` fires the error
 * callback as Cloudflare does for an invalid site key.
 *
 * A spec that defines `window.turnstile` itself before load (contact.cy.ts)
 * keeps its own: the app loads the script only when no `turnstile` exists.
 */

/** The script the app loads (`SCRIPT_URL` in src/utils/turnstile.ts), with any query. */
export const TURNSTILE_SCRIPT_URL = /^https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/;

/** The token a passing stand-in hands to the widget's callback. */
export const CYPRESS_TURNSTILE_TOKEN = 'cypress-turnstile-token';

export type TurnstileOutcome = 'pass' | 'fail';

/** JavaScript served in place of the Turnstile script. */
export function turnstileStubScript(outcome: TurnstileOutcome): string {
  const settle =
    outcome === 'pass'
      ? `w.options.callback && w.options.callback(${JSON.stringify(CYPRESS_TURNSTILE_TOKEN)});`
      : `w.options['error-callback'] && w.options['error-callback']('110100');`;
  return `(function () {
  var widgets = {};
  var next = 0;
  window.turnstile = {
    render: function (container, options) {
      var id = 'cypress-turnstile-' + (++next);
      widgets[id] = { options: options || {} };
      return id;
    },
    execute: function (id) {
      var w = widgets[id];
      if (!w) return;
      setTimeout(function () { if (widgets[id]) { ${settle} } }, 0);
    },
    reset: function () {},
    remove: function (id) { delete widgets[id]; }
  };
})();`;
}

/** Serve the stand-in for the Turnstile script request. */
export function stubTurnstile(outcome: TurnstileOutcome = 'pass'): void {
  cy.intercept('GET', TURNSTILE_SCRIPT_URL, {
    statusCode: 200,
    headers: { 'content-type': 'application/javascript; charset=utf-8' },
    body: turnstileStubScript(outcome),
  }).as('turnstileScript');
}
