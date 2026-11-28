import type { JSX } from 'react';
import { RecipientBottleView } from '../../../components/RecipientBottleView';

export default async function BottlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
  const { id } = await params;
  return <RecipientBottleView id={id} />;
}
