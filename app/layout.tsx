import type { Metadata } from 'next';
import type * as React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pi Shoreline',
  description: 'A durable reply bottle for verified Pioneers',
};

export default function RootLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
