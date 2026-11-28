'use client';

import { useEffect } from 'react';

/**
 * Anime.js choreography for the shore. Decorative only: the reply bottle's
 * 1200ms ink reveal stays on Framer Motion in ReplyBottle.tsx.
 *
 * Reduced motion: skip Anime.js completely and let CSS show the final state.
 */
export function ShoreMotion(): null {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-testid="guest-shore"]');
    if (root === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let disposed = false;
    const cleanups: Array<() => void> = [];
    root.classList.add('shore-motion-ready');

    void (async () => {
      try {
        const { animate, createDrawable, createTimeline, stagger } = await import('animejs');
        if (disposed) return;

        const all = (selector: string): Element[] => Array.from(root.querySelectorAll(selector));
        const track = (animation: { revert: () => void }): void => {
          cleanups.push(() => animation.revert());
        };

        const entrance = createTimeline({ defaults: { duration: 620, ease: 'out(3)' } });
        track(entrance);
        entrance
          .add(all('.shore-header, .eyebrow, h1, .shore-lede'), {
            y: [18, 0],
            opacity: [0, 1],
            delay: stagger(90),
          })
          .add(all('.shore-scene'), {
            scale: [0.98, 1],
            opacity: [0, 1],
            duration: 760,
          }, '-=320')
          .add(all('.shore-steps li'), {
            y: [10, 0],
            opacity: [0, 1],
            delay: stagger(70),
            ease: 'spring(1, 80, 10, 0)',
            duration: 700,
          }, '-=360');

        track(animate(createDrawable(all('.journey-out')), {
          draw: '0 1',
          duration: 900,
          delay: 260,
          ease: 'inOut(2)',
        }));
        track(animate(createDrawable(all('.journey-back')), {
          draw: '0 1',
          duration: 900,
          delay: 700,
          ease: 'inOut(2)',
        }));
        track(animate(createDrawable(all('.shore-ink')), {
          draw: '0 1',
          duration: 1200,
          delay: 1500,
          ease: 'out(3)',
        }));
        track(animate(all('.bottle-out, .bottle-back'), {
          y: [-6, 0],
          duration: 4600,
          delay: stagger(650),
          ease: 'inOutSine',
          loop: true,
          alternate: true,
        }));
        track(animate(all('.shore-wave-line'), {
          x: [-8, 8],
          duration: 7600,
          delay: stagger(900),
          ease: 'inOutSine',
          loop: true,
          alternate: true,
        }));
      } catch {
        if (!disposed) root.classList.remove('shore-motion-ready');
      }
    })();

    return () => {
      disposed = true;
      root.classList.remove('shore-motion-ready');
      cleanups.forEach((revert) => revert());
    };
  }, []);

  return null;
}
