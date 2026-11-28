'use client';

// Requires: function PiSdkLoader(): JSX.Element (foundation Task 1.2)
import type { JSX } from 'react';
import { PiSdkLoader } from '../components/PiSdkLoader';
import { GuestShore } from '../components/GuestShore';

export default function HomePage(): JSX.Element {
  return (
    <>
      <PiSdkLoader />
      <GuestShore />
    </>
  );
}
