import type { JSX } from 'react';

const privacyContactEnvName = 'PRIVACY_CONTACT_EMAIL';

export function PrivacyPage(): JSX.Element {
  const configuredContact = process.env[privacyContactEnvName];

  return (
    <main className="mx-auto max-w-2xl p-6 leading-relaxed">
      <h1 className="mb-4 text-2xl font-semibold">Privacy Policy</h1>
      <p className="mb-4">
        Data collection is essential-only: no payment data and no third-party login. We store
        only your Pi uid and Pi username from the verified Pi access token, the bottle notes
        and replies you create, and the session token that keeps you signed in.
      </p>
      <p className="mb-4">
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
