import Script from 'next/script';
import type * as React from 'react';

declare global {
  interface Window {
    Pi?: {
      init: (options: { version: string; sandbox: boolean }) => void;
    };
  }
}

export function PiSdkLoader(): React.JSX.Element {
  const initialise = (): void => {
    window.Pi?.init({ version: '2.0', sandbox: true });
  };
  return (
    <Script
      src="https://sdk.minepi.com/pi-sdk.js"
      strategy="afterInteractive"
      onLoad={initialise}
    />
  );
}
