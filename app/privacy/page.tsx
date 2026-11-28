import type { JSX } from 'react';

const privacyContactEnvName = 'PRIVACY_CONTACT_EMAIL';

export function PrivacyPage(): JSX.Element {
  const configuredContact = process.env[privacyContactEnvName];

  return (
    <main className="surface privacy">
      <h1>Privacy Policy</h1>
      <p>
        Data collection is essential-only: no payment data and no third-party login. We store
        only your Pi uid and Pi username from the verified Pi access token, the bottle notes
        and replies you create, and the session token that keeps you signed in.
      </p>
      <p>
        retention: bottle records persist so the two-sided exchange remains available to the
        two verified Pioneers; session tokens expire. To request deletion of your data,
        contact the privacy address configured through the <code>{privacyContactEnvName}</code>
        {configuredContact ? ` (${configuredContact})` : ''} environment variable.
      </p>
      <p>
        Status: this deployment is sandbox-only. No mainnet listing, no payments and no
        external approval are involved in this version of Pi Shoreline.
      </p>
    </main>
  );
}

export default PrivacyPage;
