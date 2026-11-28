import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (relativePath: string): string =>
  readFileSync(new URL(`../../${relativePath}`, import.meta.url), 'utf8');

describe('semantic drawing palette', () => {
  it('documents one source of truth for every semantic role', () => {
    const palette = read('docs/design/color-palette.md');
    for (const color of ['#dbeafe', '#1e3a5f', '#fed7aa', '#c2410c', '#a7f3d0', '#047857', '#1e293b', '#22c55e']) {
      expect(palette).toContain(color);
    }
  });

  it('uses start, success and evidence colors in the shore drawing', () => {
    const drawing = read('components/ShoreIllustration.tsx');
    expect(drawing).toContain('#fed7aa'); // sender bottle
    expect(drawing).toContain('#c2410c'); // outbound journey
    expect(drawing).toContain('#a7f3d0'); // returned bottle
    expect(drawing).toContain('#047857'); // verified return
    expect(drawing).toContain('aria-label="A bottle sent to a verified Pioneer');
  });

  it('shows the real identity endpoint in the money shot', () => {
    const drawing = read('components/ReplyBottle.tsx');
    expect(drawing).toContain('GET /v2/me');
    expect(drawing).toContain('#1e293b');
    expect(drawing).toContain('#22c55e');
  });
});
