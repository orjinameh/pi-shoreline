# Pi Shoreline — layout & motion specification

Built from the `layout-designer` doctrine (structural blueprint, responsive hierarchy,
accessibility first) and the `anime-js-animation-engine` doctrine (timelines, staggered
reveals, dynamic line drawing, GPU-friendly motion). This is the actionable spec for the
guest shore; implementation lives in `app/globals.css`, `components/GuestShore.tsx`,
`components/ShoreIllustration.tsx` and `components/ShoreMotion.tsx`.

## Overview

One editorial page. It must read, in order: *the promise → the proof → the next action*.
The drawing is the argument: a bottle leaves one Pioneer and returns with a verified human's
ink. No decorative card grid competes with that story.

## Layout

| Region | Structure | Desktop | Mobile (320–639px) |
|---|---|---|---|
| `main.shore` | single column | max 76rem, centered | full bleed minus 1.25rem gutters |
| `.shore-header` | flex row | brand left, sandbox tag right | same, tag wraps under brand |
| `.shore-hero` | editorial stack | eyebrow → serif h1 → two ledes, max 48rem | same, type scales down |
| `.shore-scene` | framed figure | illustration fills frame | illustration height capped |
| `.shore-dock` | CSS grid `0.8fr / 1.2fr` | CTA + 3-step process side by side | stacked; CTA first |
| `.shore-footer` | flex row | tagline left, privacy link right | stacked |

Rhythm: 8px spacing base. Section gaps `clamp(1.75rem, 4vw, 3rem)`. Content padding
`clamp(1.25rem, 4vw, 3rem)`.

## Components

- **Buttons / links**: 48px min height, 12px radius, solid sea gradient for primary,
  outlined for secondary, visible 3px focus ring.
- **Eyebrow**: pill, uppercase, tracked; amber dot marks "start".
- **Illustration**: 760×280 SVG; wave lines recede, outbound path is orange, return path
  green, ink is blue. Labels float free of containers.
- **Steps**: numbered list with connector rule and marker dots, never three identical cards.

## Colors

Single source of truth: `docs/design/color-palette.md`. Semantic pairs only:
start `#fed7aa/#c2410c`, success `#a7f3d0/#047857`, evidence `#1e293b/#22c55e`,
pending `#fef3c7/#b45309`, error `#fecaca/#b91c1c`. Text on light fills uses `#374151`.

## Typography

- Display: `Georgia, "Iowan Old Style", serif`, `clamp(2.5rem, 6vw, 4.4rem)`, weight 500,
  tracking `-0.035em`.
- Body: system sans, `clamp(1.05rem, 2vw, 1.25rem)` lede, line-height 1.65.
- Meta: uppercase 0.72–0.78rem, letter-spacing `0.14em`.

## Motion (Anime.js v4)

| Moment | Targets | Timeline | Ease / duration |
|---|---|---|---|
| Entrance | header, eyebrow, h1, ledes | staggered `y: 18 → 0`, `opacity: 0 → 1` | `out(3)`, 620ms, 90ms stagger |
| Scene reveal | `.shore-scene` | `scale: .98 → 1`, `opacity` | `out(3)`, 760ms |
| Journey | `.journey-out`, `.journey-back` | draw from `0 1` using `createDrawable` | `inOut(2)`, 900ms |
| Bottles | `.bottle-out`, `.bottle-back` | gentle looped `y: [-6, 0]` | `inOutSine`, 4–5s, alternate |
| Ink | `.shore-ink` | draw `0 1` after the return arc | `out(3)`, 1200ms |
| Steps | `.shore-steps li` | staggered `y: 10 → 0` | `spring(1, 80, 10, 0)` |

Motion animates `transform`, `opacity` and SVG stroke only. Nothing animated changes layout.
The money-shot reveal in `ReplyBottle.tsx` stays on Framer Motion (1200ms, reduced-motion
200ms crossfade) — Anime.js is choreography for the shore, not a replacement for the core
product animation.

## Responsive

- 320px: one column, 44px minimum touch targets, no horizontal scroll.
- 768px: dock still stacked; illustration scales with container.
- 960px+: dock becomes two columns; hero and scene keep a single reading column.

## Accessibility

- `prefers-reduced-motion: reduce` → skip Anime.js entirely and render final state;
  CSS also forces `animation-duration: 0ms`.
- Focus rings 3px amber, offset 3px; keyboard path: sign-in → privacy.
- SVG has `role="img"` and an `aria-label`; decorative paths are hidden.
- Contrast: `#374151` on `#f8fbff` is 10.9:1; `#64748b` on white is 4.8:1.

## Design tokens

Defined in `:root` of `app/globals.css`: `--ink`, `--muted`, `--sea`, `--sea-deep`,
`--foam`, `--sand`, `--amber`, `--success`, `--line`, `--serif`, `--radius`, `--shadow`.
